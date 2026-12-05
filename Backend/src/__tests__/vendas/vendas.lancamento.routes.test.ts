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

  const Pedido = (quantidade: number, valor: string) => ({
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

  it('POST lança a venda com número gerado, NF-e, conta em aberto e baixa de estoque', async () => {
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
    const res = await request(app).post(BASE).send(Pedido(2, '20.00'));

    expect(res.status).toBe(409);
    expect(await sql`SELECT 1 FROM "Vendas" WHERE "codCliente" = ${codCliente}`).toHaveLength(1);
  });

  it('POST seguinte recebe o próximo número', async () => {
    const res = await request(app).post(BASE).send(Pedido(1, '10.00'));

    expect(res.status).toBe(201);
    expect(res.body.numero).toBe('000000002');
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
