import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../app';
import sql from '../../lib/db';

// Estas rotas gravam no banco real (sem rollback). Usamos uma descrição fixa e limpamos
// qualquer resquício de execuções anteriores antes de começar e ao final.
const DESCRICAO_TESTE = 'Formatação Teste';

describe('Servicos routes', () => {
  beforeAll(async () => {
    await sql`DELETE FROM "Servicos" WHERE "servico" = ${DESCRICAO_TESTE}`;
  });

  afterAll(async () => {
    // DELETE (não soft delete) do serviço do ciclo de vida — ele fica com isActive=false
    // após o teste de remoção, mas a linha continuaria existindo.
    await sql`DELETE FROM "Servicos" WHERE "servico" = ${DESCRICAO_TESTE}`;

    await sql.end();
  });

  it('GET /api/servicos retorna 200 e um array', async () => {
    const res = await request(app).get('/api/servicos');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('GET /api/servicos/:id inexistente retorna 404 com mensagem PT', async () => {
    const res = await request(app).get('/api/servicos/999999');
    expect(res.status).toBe(404);
    expect(res.body.mensagem).toBeDefined();
  });

  it('POST /api/servicos com payload inválido retorna 400', async () => {
    const res = await request(app).post('/api/servicos').send({});
    expect(res.status).toBe(400);
  });

  it('POST /api/servicos com valor fora do formato decimal retorna 400', async () => {
    const res = await request(app)
      .post('/api/servicos')
      .send({ servico: 'Formatação', valor: '150' });
    expect(res.status).toBe(400);
  });

  describe('ciclo de vida de um serviço', () => {
    const SERVICO_TESTE = { servico: DESCRICAO_TESTE, valor: '150.00' };
    let codServicoCriado: number;

    it('POST cria o serviço só com descrição e valor', async () => {
      const res = await request(app).post('/api/servicos').send(SERVICO_TESTE);

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject(SERVICO_TESTE);
      expect(res.body).not.toHaveProperty('codFuncionario');
      expect(res.body.isActive).toBe(true);

      codServicoCriado = res.body.codServico;
    });

    it('GET /api/servicos/:id recupera o serviço recém-criado com os mesmos valores', async () => {
      const res = await request(app).get(`/api/servicos/${codServicoCriado}`);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject(SERVICO_TESTE);
    });

    it('DELETE /api/servicos/:id remove o serviço', async () => {
      const res = await request(app).delete(`/api/servicos/${codServicoCriado}`);
      expect(res.status).toBe(204);
    });

    it('GET /api/servicos/:id após a remoção continua retornando o registro, inativo', async () => {
      const res = await request(app).get(`/api/servicos/${codServicoCriado}`);
      expect(res.status).toBe(200);
      expect(res.body.isActive).toBe(false);
    });
  });
});
