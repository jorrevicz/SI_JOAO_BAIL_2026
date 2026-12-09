import { describe, it, expect, afterAll } from 'vitest';
import sql from '../../lib/db';
import withTestTransaction from '../helpers/db-helper';
import { ProcedimentosRepository } from '../../modules/procedimentos/procedimentos.repository';

const repo = new ProcedimentosRepository();

describe('ProcedimentosRepository (rollback)', () => {
  afterAll(async () => {
    await sql.end();
  });

  it('Create insere e FindById recupera dentro da transação', async () => {
    await withTestTransaction(async (transaction) => {
      const novo = await repo.Create({ procedimento: 'Há lacres?' }, 1, transaction);

      expect(novo.codProcedimento).toBeDefined();

      const achado = await repo.FindById(novo.codProcedimento, transaction);
      expect(achado?.procedimento).toBe('Há lacres?');
    });
  });

  it('Update altera o nome do procedimento dentro da transação', async () => {
    await withTestTransaction(async (transaction) => {
      const novo = await repo.Create({ procedimento: 'Original' }, 1, transaction);

      const atualizado = await repo.Update(
        novo.codProcedimento,
        { procedimento: 'Atualizado', isActive: true },
        1,
        transaction
      );

      expect(atualizado?.procedimento).toBe('Atualizado');
    });
  });

  it('Delete faz soft delete (isActive=false) dentro da transação', async () => {
    await withTestTransaction(async (transaction) => {
      const novo = await repo.Create({ procedimento: 'Para Excluir' }, 1, transaction);

      await repo.Delete(novo.codProcedimento, 1, transaction);

      const achado = await repo.FindById(novo.codProcedimento, transaction);
      expect(achado?.isActive).toBe(false);
    });
  });

  it('ListAtivos traz só os ativos e Update reativa um procedimento excluído', async () => {
    await withTestTransaction(async (transaction) => {
      const ativo = await repo.Create({ procedimento: 'ATIVO LISTA' }, 1, transaction);
      const excluido = await repo.Create({ procedimento: 'EXCLUÍDO LISTA' }, 1, transaction);
      await repo.Delete(excluido.codProcedimento, 1, transaction);

      const codigos = (await repo.ListAtivos(transaction)).map((item) => item.codProcedimento);
      expect(codigos).toContain(ativo.codProcedimento);
      expect(codigos).not.toContain(excluido.codProcedimento);

      const reativado = await repo.Update(
        excluido.codProcedimento,
        { procedimento: 'EXCLUÍDO LISTA', isActive: true },
        1,
        transaction
      );
      expect(reativado?.isActive).toBe(true);
    });
  });

  it('Create põe o novo procedimento no fim da lista e Reordenar troca a ordem', async () => {
    await withTestTransaction(async (transaction) => {
      const primeiro = await repo.Create({ procedimento: 'PRIMEIRO ORDEM' }, 1, transaction);
      const segundo = await repo.Create({ procedimento: 'SEGUNDO ORDEM' }, 1, transaction);

      expect(segundo.ordem).toBe(primeiro.ordem + 1);

      const todos = (await repo.List(1000, 0, transaction))
        .sort((a, b) => a.ordem - b.ordem)
        .map((item) => item.codProcedimento);
      const reordenados = [
        segundo.codProcedimento,
        primeiro.codProcedimento,
        ...todos.filter(
          (codigo) => codigo !== primeiro.codProcedimento && codigo !== segundo.codProcedimento
        ),
      ];

      await repo.Reordenar(reordenados, 1, transaction);

      const ativos = (await repo.ListAtivos(transaction)).map((item) => item.codProcedimento);
      expect(ativos.indexOf(segundo.codProcedimento)).toBeLessThan(
        ativos.indexOf(primeiro.codProcedimento)
      );
    });
  });

  it('HasDependents retorna false quando não há checagens vinculadas', async () => {
    await withTestTransaction(async (transaction) => {
      const novo = await repo.Create({ procedimento: 'Sem checagens' }, 1, transaction);

      const temDependentes = await repo.HasDependents(novo.codProcedimento, transaction);
      expect(temDependentes).toBe(false);
    });
  });
});
