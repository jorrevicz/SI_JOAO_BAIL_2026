import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../app';
import sql from '../../lib/db';
import { ClientesRepository } from '../../modules/clientes/clientes.repository';
import { FormasPagamentoRepository } from '../../modules/formas-pagamento/formasPagamento.repository';
import { ContasReceberRepository } from '../../modules/contas-receber/contasReceber.repository';

const BASE = '/api/contas-receber';

describe('ContasReceber routes', () => {
  let codPais: number;
  let codEstado: number;
  let codCidade: number;
  let codCondDePag: number;
  let codCliente: number;
  let codFormaDePag: number;

  beforeAll(async () => {
    const [pais] = await sql<{ codPais: number }[]>`
            INSERT INTO "Paises" ( "pais", "sigla", "ddi", "moeda", "codUser" )
            VALUES ( 'ROTACR', 'RR', '77', 'ZZZ', 1 )
            RETURNING "codPais"
        `;
    codPais = pais.codPais;

    const [estado] = await sql<{ codEstado: number }[]>`
            INSERT INTO "Estados" ( "codPais", "uf", "estado", "codUser" )
            VALUES ( ${codPais}, 'RC', 'Estado Rota CR', 1 )
            RETURNING "codEstado"
        `;
    codEstado = estado.codEstado;

    const [cidade] = await sql<{ codCidade: number }[]>`
            INSERT INTO "Cidades" ( "codEstado", "cidade", "ddd", "codUser" )
            VALUES ( ${codEstado}, 'Cidade Rota Contas Receber', '11', 1 )
            RETURNING "codCidade"
        `;
    codCidade = cidade.codCidade;

    const [condicao] = await sql<{ codCondDePag: number }[]>`
            INSERT INTO "CondicaoDePagamento"
                ( "descricao", "juroCondPag", "multaCondPag", "descontoCondPag", "codUser" )
            VALUES ( 'Condição Rota Contas Receber', 0, 0, 0, 1 )
            RETURNING "codCondDePag"
        `;
    codCondDePag = condicao.codCondDePag;

    const cliente = await new ClientesRepository().Create(
      {
        codCidade,
        codCondDePag,
        cliente: 'Cliente Rota Contas Receber',
        tipoPessoa: 'JURIDICA',
        cepCl: '01310100',
        foneCl: '551133331111',
      } as never,
      1
    );
    codCliente = cliente.codCliente;

    const forma = await new FormasPagamentoRepository().Create(
      { formaDePag: 'Forma Rota Contas Receber', prazoCompensacao: 0 },
      1
    );
    codFormaDePag = forma.codFormaDePag;
  });

  afterAll(async () => {
    await sql`DELETE FROM "ContasAReceber"    WHERE "codCliente"    = ${codCliente}`;
    await sql`DELETE FROM "Clientes"          WHERE "codCliente"    = ${codCliente}`;
    await sql`DELETE FROM "CondicaoDePagamento" WHERE "codCondDePag" = ${codCondDePag}`;
    await sql`DELETE FROM "FormaDePagamento"  WHERE "codFormaDePag" = ${codFormaDePag}`;
    await sql`DELETE FROM "Cidades"           WHERE "codCidade"     = ${codCidade}`;
    await sql`DELETE FROM "Estados"           WHERE "codEstado"     = ${codEstado}`;
    await sql`DELETE FROM "Paises"            WHERE "codPais"       = ${codPais}`;

    await sql.end();
  });

  it('GET /api/contas-receber retorna 200 e um array', async () => {
    const res = await request(app).get(BASE);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('GET /api/contas-receber/:numero/:modelo/:serie/:parcela inexistente retorna 404', async () => {
    const res = await request(app).get(`${BASE}/099999999/99/99/${codCliente}/99`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ mensagem: 'Conta a receber não encontrada.' });
  });

  it('GET /api/contas-receber/validar com formato inválido retorna 400 com erros por campo', async () => {
    const res = await request(app)
      .get(`${BASE}/validar`)
      .query({ numero: '1', modelo: 'ab', serie: '01', codCliente, parcela: 1 });

    expect(res.status).toBe(400);
    expect(res.body.erros).toHaveProperty('numero');
    expect(res.body.erros).toHaveProperty('modelo');
  });

  it('GET /api/contas-receber/validar com documento inédito retorna 200', async () => {
    const res = await request(app)
      .get(`${BASE}/validar`)
      .query({ numero: '000000209', modelo: '01', serie: '01', codCliente, parcela: 1 });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ valido: true });
  });

  // A conta não é cadastrada pela API: nasce da origem. Nos testes, vem do repository.
  async function CriarContaEmAberto(numero: string) {
    await new ContasReceberRepository().Create(
      {
        numero,
        modelo: '01',
        serie: '01',
        parcela: 1,
        codCliente,
        codFormaDePag,
        dtVencimento: '2026-01-10',
        valor: '100.00',
        juro: '0.00',
        desconto: '0.00',
        multa: '0.00',
      },
      1
    );

    return `${BASE}/${numero}/01/01/${codCliente}/1`;
  }

  it('GET /api/contas-receber/validar com documento já cadastrado retorna 409', async () => {
    await CriarContaEmAberto('000000210');

    const res = await request(app)
      .get(`${BASE}/validar`)
      .query({ numero: '000000210', modelo: '01', serie: '01', codCliente, parcela: 1 });

    expect(res.status).toBe(409);
  });

  it('PATCH .../baixar registra a baixa uma única vez', async () => {
    const id = await CriarContaEmAberto('000000220');

    const previa = await request(app).post(`${id}/baixar/previa`).send({ dtBaixa: '2026-01-10' });
    expect(previa.status).toBe(200);
    expect(previa.body.vlrTotal).toBe('100.00');

    const res = await request(app).patch(`${id}/baixar`).send({ dtBaixa: '2026-01-10' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ dtBaixa: '2026-01-10', valorBaixa: '100.00' });

    const repetida = await request(app).patch(`${id}/baixar`).send({ dtBaixa: '2026-01-10' });
    expect(repetida.status).toBe(409);
  });

  it('PATCH .../baixar com data futura retorna 400', async () => {
    const id = await CriarContaEmAberto('000000221');

    const res = await request(app).patch(`${id}/baixar`).send({ dtBaixa: '2999-01-01' });

    expect(res.status).toBe(400);
    expect(res.body.erros).toHaveProperty('dtBaixa');
  });

  it('Sem cadastro, edição, cancelamento nem exclusão avulsos (404)', async () => {
    const id = await CriarContaEmAberto('000000222');

    expect((await request(app).post(BASE).send({})).status).toBe(404);
    expect((await request(app).patch(`${id}/cancelar`).send({})).status).toBe(404);
    expect((await request(app).put(id).send({})).status).toBe(404);
    expect((await request(app).delete(id)).status).toBe(404);
  });
});
