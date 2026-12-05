import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../app';
import sql from '../../lib/db';

const BASE = '/api/vendas';

describe('Vendas routes', () => {
  afterAll(async () => {
    await sql.end();
  });

  it('GET lista retorna 200 e um array', async () => {
    const res = await request(app).get(BASE);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('GET pela chave inexistente retorna 404', async () => {
    const res = await request(app).get(`${BASE}/000000999/55/01/1`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ mensagem: 'Venda não encontrada.' });
  });
});
