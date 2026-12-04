import { describe, it, expect, afterAll } from 'vitest';
import sql from '../../lib/db';
import withTestTransaction from '../helpers/db-helper';
import { ServicosRepository } from '../../modules/servicos/servicos.repository';

const repo = new ServicosRepository();

describe('ServicosRepository (rollback)', () => {
  afterAll(async () => {
    await sql.end();
  });

  it('Create insere só descrição e valor e FindById recupera dentro da transação', async () => {
    await withTestTransaction(async (transaction) => {
      const dados = { servico: 'Formatação', valor: '150.00' };

      const novo = await repo.Create(dados, 1, transaction);

      expect(novo.codServico).toBeDefined();
      expect(novo.servico).toBe(dados.servico);
      expect(novo.valor).toBe(dados.valor);
      // O responsável é definido a cada execução da OS (ServicosOdS), não no catálogo.
      expect(novo).not.toHaveProperty('codFuncionario');

      const achado = await repo.FindById(novo.codServico, transaction);
      expect(achado).toMatchObject(dados);
    });
  });

  it('List devolve o serviço com descrição e valor', async () => {
    await withTestTransaction(async (transaction) => {
      const novo = await repo.Create({ servico: 'Listado', valor: '80.00' }, 1, transaction);

      const listados = await repo.List(1, novo.codServico - 1, transaction);

      expect(listados).toHaveLength(1);
      expect(listados[0]).toMatchObject({ codServico: novo.codServico, servico: 'Listado' });
    });
  });

  it('Delete faz soft delete e uma nova busca por FindById o retorna inativo', async () => {
    await withTestTransaction(async (transaction) => {
      const novo = await repo.Create({ servico: 'Para Excluir', valor: '50.00' }, 1, transaction);

      await repo.Delete(novo.codServico, 1, transaction);

      const achado = await repo.FindById(novo.codServico, transaction);
      expect(achado?.isActive).toBe(false);
    });
  });

  it('HasDependents retorna false quando não há execuções de OS vinculadas', async () => {
    await withTestTransaction(async (transaction) => {
      const novo = await repo.Create({ servico: 'Sem Vínculo', valor: '30.00' }, 1, transaction);

      const temDependentes = await repo.HasDependents(novo.codServico, transaction);
      expect(temDependentes).toBe(false);
    });
  });
});
