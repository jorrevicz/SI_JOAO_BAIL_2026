import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../app';
import sql from '../../lib/db';
import {
  criarCidadeDeTeste,
  criarClienteDeTeste,
  criarFormaDePagamentoDeTeste,
  criarProdutoDeTeste,
} from '../helpers/fixtures';

const BASE = '/api/ordens-servico';

describe('Faturamento da OS — rotas', () => {
  let codCliente: number;
  let codCondDePag: number;
  let codFormaDePag: number;
  let codProduto: number;
  let codPeca: number;
  let codServico: number;
  let codFuncionario: number;
  let codCargo: number;
  let numOdS: number;
  let numOdSCancelada: number;

  // OS executada: 1 serviço (2 × 150,00) e 2 peças substituídas (2 × 40,00).
  async function CriarOSExecutada(): Promise<number> {
    const [aparelho] = await sql<{ codAparelho: number }[]>`
      INSERT INTO "Aparelhos" ( "modelo", "voltagem", "garantia", "codUser" )
      VALUES ( 'MODELO FAT', '110', 'NÃO', 1 )
      RETURNING "codAparelho"
    `;
    const [os] = await sql<{ numOdS: number }[]>`
      INSERT INTO "OrdemDeServicos"
        ( "codCliente", "atendente", "defeito", "tipoOdS", "codAparelho", "dtAtendimento",
          "dtExecucao", "situacao", "codUser" )
      VALUES
        ( ${codCliente}, 'ANA', 'NÃO LIGA', 'NORMAL', ${aparelho.codAparelho},
          CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'Executada', 1 )
      RETURNING "numOdS"
    `;
    await sql`
      INSERT INTO "ServicosOdS"
        ( "codServico", "numOdS", "qtdServico", "codFuncionario", "vlrUnitario", "codUser" )
      VALUES ( ${codServico}, ${os.numOdS}, 2, ${codFuncionario}, 150.00, 1 )
    `;
    await sql`
      INSERT INTO "SubstituirPecasOdS" ( "codPeca", "numOdS", "qtdPeca", "vlrUnitarioPeca", "codUser" )
      VALUES ( ${codPeca}, ${os.numOdS}, 2, 40.00, 1 )
    `;

    return os.numOdS;
  }

  const Faturamento = (tipo: 'pecas' | 'servicos', numero: string, valor: string) => ({
    tipo,
    numero,
    modelo: tipo === 'pecas' ? '55' : '99',
    serie: '88',
    codCondDePag,
    dtEmissao: '2026-01-10',
    fretePorConta: tipo === 'pecas' ? 'Sem frete' : undefined,
    parcelas: [{ numParcela: 1, codFormaDePag, valor, dtVencimento: '2026-02-10' }],
  });

  beforeAll(async () => {
    await sql.begin(async (transaction) => {
      codCliente = await criarClienteDeTeste(transaction);
      codFormaDePag = await criarFormaDePagamentoDeTeste(transaction);
      codProduto = await criarProdutoDeTeste(transaction, 'PRODUTO PECA FAT');
      await transaction`UPDATE "Produtos" SET "estoque" = 5 WHERE "codProd" = ${codProduto}`;

      [{ codCondDePag }] = await transaction<{ codCondDePag: number }[]>`
        SELECT "codCondDePag" FROM "Clientes" WHERE "codCliente" = ${codCliente}
      `;
      await transaction`
        INSERT INTO "Parcelas"
          ( "numParcela", "codCondDePag", "codFormaDePag", "percentual", "numDias", "codUser" )
        VALUES ( 1, ${codCondDePag}, ${codFormaDePag}, 100, 30, 1 )
      `;

      [{ codPeca }] = await transaction<{ codPeca: number }[]>`
        INSERT INTO "Pecas" ( "peca", "codProduto", "codUser" )
        VALUES ( 'PECA FAT', ${codProduto}, 1 )
        RETURNING "codPeca"
      `;
      [{ codServico }] = await transaction<{ codServico: number }[]>`
        INSERT INTO "Servicos" ( "servico", "valor", "codUser" )
        VALUES ( 'SERVICO FAT', 150.00, 1 )
        RETURNING "codServico"
      `;
      [{ codCargo }] = await transaction<{ codCargo: number }[]>`
        INSERT INTO "Cargos" ( "cargo", "codUser" ) VALUES ( 'TÉCNICO FAT', 1 )
        RETURNING "codCargo"
      `;
      const codCidade = await criarCidadeDeTeste(transaction);
      [{ codFuncionario }] = await transaction<{ codFuncionario: number }[]>`
        INSERT INTO "Funcionarios" ( "codCidade", "codCargo", "funcionario", "funcFone", "codUser" )
        VALUES ( ${codCidade}, ${codCargo}, 'TÉCNICO FAT', '11999990000', 1 )
        RETURNING "codFuncionario"
      `;
    });

    numOdS = await CriarOSExecutada();
    numOdSCancelada = await CriarOSExecutada();
  });

  afterAll(async () => {
    for (const tabela of [
      'ProdutoNfeSaidas',
      'NFeSaidas',
      'ServicoNfseSaidas',
      'NFSeSaidas',
      'ContasAReceber',
      'VendaParcelas',
      'VendaProduto',
      'VendaServico',
      'Vendas',
    ]) {
      await sql`DELETE FROM ${sql(tabela)} WHERE "codCliente" = ${codCliente}`;
    }
    await sql`DELETE FROM "ServicosOdS" WHERE "numOdS" IN ( ${numOdS}, ${numOdSCancelada} )`;
    await sql`DELETE FROM "SubstituirPecasOdS" WHERE "numOdS" IN ( ${numOdS}, ${numOdSCancelada} )`;
    await sql`DELETE FROM "OrdemDeServicos" WHERE "numOdS" IN ( ${numOdS}, ${numOdSCancelada} )`;
    await sql`DELETE FROM "Funcionarios" WHERE "codFuncionario" = ${codFuncionario}`;
    await sql`DELETE FROM "Cargos" WHERE "codCargo" = ${codCargo}`;
    await sql`DELETE FROM "Servicos" WHERE "codServico" = ${codServico}`;
    await sql`DELETE FROM "Pecas" WHERE "codPeca" = ${codPeca}`;
    await sql.end();
  });

  it('GET .../faturamento mostra peças (como produto) e serviços a faturar', async () => {
    const res = await request(app).get(`${BASE}/${numOdS}/faturamento`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      codCliente,
      codCondDePag,
      pecas: { itens: [{ codProduto, quantidade: 2, valorUnitario: '40.00' }], total: '80.00' },
      servicos: { itens: [{ codServico, quantidade: 2 }], total: '300.00', venda: null },
    });
  });

  it('POST .../faturamento/parcelas sugere as parcelas sobre o total do grupo', async () => {
    const res = await request(app)
      .post(`${BASE}/${numOdS}/faturamento/parcelas`)
      .send({ tipo: 'servicos', codCondDePag, dtEmissao: '2026-01-10' });

    expect(res.status).toBe(200);
    expect(res.body.parcelas).toHaveLength(1);
    expect(res.body.parcelas[0].valor).toBe('300.00');
  });

  it('POST .../faturamento das peças exige o frete por conta (400)', async () => {
    const res = await request(app)
      .post(`${BASE}/${numOdS}/faturamento`)
      .send({ ...Faturamento('pecas', '000000881', '80.00'), fretePorConta: undefined });

    expect(res.status).toBe(400);
    expect(res.body.erros.fretePorConta).toBeDefined();
  });

  it('PATCH .../entrega recusa OS ainda não faturada (409)', async () => {
    const res = await request(app).patch(`${BASE}/${numOdS}/entrega`).send({ entreguePara: 'ANA' });

    expect(res.status).toBe(409);
  });

  it('fatura os serviços: venda com NFS-e e contas vinculadas à OS', async () => {
    const res = await request(app)
      .post(`${BASE}/${numOdS}/faturamento`)
      .send(Faturamento('servicos', '000000882', '300.00'));

    expect(res.status).toBe(201);
    expect(res.body.servicos.venda).toMatchObject({ numero: '000000882', modelo: '99' });

    const venda = await request(app).get(`/api/vendas/000000882/99/88/${codCliente}`);
    expect(venda.body).toMatchObject({ tipo: 'servicos', numOdS, vlrTotal: '300.00' });
    expect(venda.body.notaServico).toMatchObject({ isActive: true });

    const contas = await request(app).get(`/api/contas-receber?numOdS=${numOdS}`);
    expect(contas.body).toHaveLength(1);
    expect(contas.body[0]).toMatchObject({ numOdS, numero: '000000882' });

    const notas = await request(app).get(`/api/notas-fiscais/servicos?numOdS=${numOdS}`);
    expect(notas.body).toHaveLength(1);
    expect(notas.body[0].vlrTotalNota).toBe('300.00');

    const os = await request(app).get(`${BASE}/${numOdS}`);
    expect(os.body.situacao).toBe('Executada');
  });

  it('GET /api/ordens-servico traz a venda dos serviços e as parcelas em aberto da OS', async () => {
    const res = await request(app).get(`${BASE}?codCliente=${codCliente}`);
    const linha = res.body.find((os: { numOdS: number }) => os.numOdS === numOdS);

    expect(linha).toMatchObject({
      vendaServicos: { numero: '000000882', modelo: '99', serie: '88', codCliente },
      vendaPecas: null,
      parcelasEmAberto: 1,
    });
  });

  it('recusa faturar de novo o mesmo grupo (409)', async () => {
    const res = await request(app)
      .post(`${BASE}/${numOdS}/faturamento`)
      .send(Faturamento('servicos', '000000883', '300.00'));

    expect(res.status).toBe(409);
  });

  it('fatura as peças: baixa o estoque do produto e marca a OS como faturada', async () => {
    const res = await request(app)
      .post(`${BASE}/${numOdS}/faturamento`)
      .send(Faturamento('pecas', '000000884', '80.00'));

    expect(res.status).toBe(201);

    const [produto] = await sql<{ estoque: number }[]>`
      SELECT "estoque" FROM "Produtos" WHERE "codProd" = ${codProduto}
    `;
    expect(produto.estoque).toBe(3);

    const os = await request(app).get(`${BASE}/${numOdS}`);
    expect(os.body.situacao).toBe('Faturada');
  });

  it('DELETE da OS faturada é recusado (409)', async () => {
    const res = await request(app).delete(`${BASE}/${numOdS}`);

    expect(res.status).toBe(409);
  });

  it('PATCH .../entrega recusa OS com parcela a receber sem baixa (409)', async () => {
    const res = await request(app)
      .patch(`${BASE}/${numOdS}/entrega`)
      .send({ entreguePara: 'MARIA' });

    expect(res.status).toBe(409);
  });

  it('PATCH .../entrega registra quem retirou e marca a OS como entregue', async () => {
    // Recebimento de todas as parcelas das vendas da OS.
    await sql`
      UPDATE "ContasAReceber"
      SET    "dtBaixa" = '2026-01-15', "valorBaixa" = "valor" + "juro"
      WHERE  "numOdS" = ${numOdS}
    `;

    const res = await request(app)
      .patch(`${BASE}/${numOdS}/entrega`)
      .send({ entreguePara: 'MARIA' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ situacao: 'Entregue', entreguePara: 'MARIA' });
  });

  it('a venda de uma OS entregue não pode ser cancelada (409)', async () => {
    const res = await request(app)
      .patch(`/api/vendas/000000884/55/88/${codCliente}/cancelar`)
      .send({ justificativaCancelamento: 'ERRO' });

    expect(res.status).toBe(409);
  });

  it('PATCH .../cancelar cancela a OS, as vendas e devolve o estoque', async () => {
    await request(app)
      .post(`${BASE}/${numOdSCancelada}/faturamento`)
      .send(Faturamento('pecas', '000000885', '80.00'))
      .expect(201);

    const res = await request(app)
      .patch(`${BASE}/${numOdSCancelada}/cancelar`)
      .send({ justificativaCancelamento: 'DESISTÊNCIA' });

    expect(res.status).toBe(204);

    const os = await request(app).get(`${BASE}/${numOdSCancelada}`);
    expect(os.body).toMatchObject({ situacao: 'Cancelada', isActive: false });

    const venda = await request(app).get(`/api/vendas/000000885/55/88/${codCliente}`);
    expect(venda.body.isActive).toBe(false);

    const [produto] = await sql<{ estoque: number }[]>`
      SELECT "estoque" FROM "Produtos" WHERE "codProd" = ${codProduto}
    `;
    expect(produto.estoque).toBe(3);
  });
});
