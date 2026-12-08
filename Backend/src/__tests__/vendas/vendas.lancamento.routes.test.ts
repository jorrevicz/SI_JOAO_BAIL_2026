import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../app';
import sql from '../../lib/db';
import {
  criarClienteDeTeste,
  criarCondicaoDePagamentoDeTeste,
  criarFormaDePagamentoDeTeste,
  criarProdutoDeTeste,
} from '../helpers/fixtures';

const BASE = '/api/vendas';

describe('Vendas routes — lançamento', () => {
  let codCliente: number;
  let codCondDePag: number;
  let codFormaDePag: number;
  let codProduto: number;

  const Pedido = (quantidade: number, valor: string, numero = '000000001') => ({
    numero,
    modelo: '55',
    serie: '77',
    codCliente,
    codCondDePag,
    dtEmissao: '2026-01-10',
    dtSaida: '2026-01-10',
    frete: '0.00',
    seguro: '0.00',
    despesas: '0.00',
    itens: [{ codProduto, quantidade, desconto: '0.00' }],
    parcelas: [{ numParcela: 1, codFormaDePag, valor, dtVencimento: '2026-02-10' }],
    fretePorConta: 'Sem frete',
  });

  // Dados comitados (as rotas usam o `sql` da aplicação); o banco de teste é descartável,
  // mas as linhas da série 77 saem no afterAll para não afetar outros arquivos.
  beforeAll(async () => {
    await sql.begin(async (transaction) => {
      codCliente = await criarClienteDeTeste(transaction);
      codCondDePag = await criarCondicaoDePagamentoDeTeste(transaction);
      codFormaDePag = await criarFormaDePagamentoDeTeste(transaction);
      codProduto = await criarProdutoDeTeste(transaction, 'PRODUTO VENDA');
      await transaction`UPDATE "Produtos" SET "estoque" = 3 WHERE "codProd" = ${codProduto}`;
    });
  });

  afterAll(async () => {
    for (const tabela of [
      'ProdutoNfeSaidas',
      'NFeSaidas',
      'ContasAReceber',
      'VendaParcelas',
      'VendaProduto',
      'Vendas',
    ]) {
      await sql`DELETE FROM ${sql(tabela)} WHERE "codCliente" = ${codCliente}`;
    }
    await sql.end();
  });

  it('POST lança a venda com o número informado, NF-e, conta em aberto e baixa de estoque', async () => {
    const res = await request(app).post(BASE).send(Pedido(2, '20.00'));

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      numero: '000000001',
      vlrTotal: '20.00',
      itens: [{ valorUnitario: '10.00', quantidade: 2 }],
      notaFiscal: { fretePorConta: 'Sem frete', isActive: true },
    });

    const [conta] = await sql`
      SELECT * FROM "ContasAReceber" WHERE "codCliente" = ${codCliente}
    `;
    expect(conta).toMatchObject({ numero: '000000001', valor: '20.00', dtBaixa: null });

    const [produto] = await sql`SELECT "estoque" FROM "Produtos" WHERE "codProd" = ${codProduto}`;
    expect(produto.estoque).toBe(1);
  });

  it('POST sem estoque retorna 409 e não grava nada', async () => {
    const res = await request(app)
      .post(BASE)
      .send(Pedido(2, '20.00', '000000009'));

    expect(res.status).toBe(409);
    expect(await sql`SELECT 1 FROM "Vendas" WHERE "codCliente" = ${codCliente}`).toHaveLength(1);
  });

  it('POST com número já usado retorna 409; GET /validar acompanha', async () => {
    expect((await request(app).post(BASE).send(Pedido(1, '10.00'))).status).toBe(409);

    const chave = { numero: '000000001', modelo: '55', serie: '77', codCliente };
    expect((await request(app).get(`${BASE}/validar`).query(chave)).status).toBe(409);

    const livre = await request(app)
      .get(`${BASE}/validar`)
      .query({ ...chave, numero: '000000002' });
    expect(livre.body).toEqual({ valido: true });
  });

  it('POST sem número retorna 400 com erro no campo', async () => {
    const res = await request(app)
      .post(BASE)
      .send({ ...Pedido(1, '10.00'), numero: undefined });

    expect(res.status).toBe(400);
    expect(res.body.erros).toHaveProperty('numero');
  });

  it('POST de outro número é lançado', async () => {
    const res = await request(app)
      .post(BASE)
      .send(Pedido(1, '10.00', '000000002'));

    expect(res.status).toBe(201);
    expect(res.body.numero).toBe('000000002');
  });

  it('PATCH cancelar sem justificativa retorna 400', async () => {
    const res = await request(app).patch(`${BASE}/000000002/55/77/${codCliente}/cancelar`).send({});

    expect(res.status).toBe(400);
    expect(res.body.erros).toHaveProperty('justificativaCancelamento');
  });

  it('PATCH cancelar com parcela recebida retorna 409 e não altera nada', async () => {
    await sql`
      UPDATE "ContasAReceber" SET "dtBaixa" = '2026-01-11', "valorBaixa" = "valor"
      WHERE "codCliente" = ${codCliente} AND "numero" = '000000001'
    `;

    const res = await request(app)
      .patch(`${BASE}/000000001/55/77/${codCliente}/cancelar`)
      .send({ justificativaCancelamento: 'Desistência' });

    expect(res.status).toBe(409);
    const [venda] = await sql`
      SELECT "isActive" FROM "Vendas" WHERE "codCliente" = ${codCliente} AND "numero" = '000000001'
    `;
    expect(venda.isActive).toBe(true);
  });

  it('PATCH cancelar desativa venda, nota e contas e devolve o estoque', async () => {
    const url = `${BASE}/000000002/55/77/${codCliente}/cancelar`;
    const res = await request(app).patch(url).send({ justificativaCancelamento: 'Desistência' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ isActive: false, notaFiscal: { isActive: false } });

    const [conta] = await sql`
      SELECT "isActive" FROM "ContasAReceber"
      WHERE "codCliente" = ${codCliente} AND "numero" = '000000002'
    `;
    expect(conta.isActive).toBe(false);

    const [produto] = await sql`SELECT "estoque" FROM "Produtos" WHERE "codProd" = ${codProduto}`;
    expect(produto.estoque).toBe(1);

    expect((await request(app).patch(url).send({ justificativaCancelamento: 'x' })).status).toBe(
      409
    );
  });

  it('GET /api/notas-fiscais/saidas lista a nota com cliente e total', async () => {
    const res = await request(app).get(`/api/notas-fiscais/saidas?codCliente=${codCliente}`);

    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({
      numero: '000000001',
      cliente: 'CLIENTE DE TESTE',
      vlrTotalNota: '20.00',
    });
  });

  it('POST sem itens retorna 400 com erro no campo', async () => {
    const res = await request(app)
      .post(BASE)
      .send({ ...Pedido(1, '10.00'), itens: [] });

    expect(res.status).toBe(400);
    expect(res.body.erros).toHaveProperty('itens');
  });

  it('POST /parcelas gera as parcelas pela condição (400 se ela não tem parcelas)', async () => {
    const res = await request(app).post(`${BASE}/parcelas`).send(Pedido(1, '10.00'));

    expect(res.status).toBe(400);
  });
});
