import { describe, it, expect, afterAll } from 'vitest';
import sql from '../../lib/db';
import withTestTransaction from '../helpers/db-helper';
import { criarClienteDeTeste, criarFormaDePagamentoDeTeste } from '../helpers/fixtures';
import { ContasReceberRepository } from '../../modules/contas-receber/contasReceber.repository';
import type { ContaAReceberId } from '../../modules/contas-receber/contasReceber.repository';

const repo = new ContasReceberRepository();

describe('ContasReceberRepository (rollback)', () => {
  afterAll(async () => {
    await sql.end();
  });

  it('Create insere e FindById recupera dentro da transação', async () => {
    await withTestTransaction(async (transaction) => {
      const codCliente = await criarClienteDeTeste(transaction);
      const codFormaDePag = await criarFormaDePagamentoDeTeste(transaction);

      const nova = await repo.Create(
        {
          numero: '000000001',
          modelo: '01',
          serie: '01',
          parcela: 1,
          codCliente,
          codFormaDePag,
          dtVencimento: '2026-01-10',
          valor: '150.00',
          juro: '0.00',
          desconto: '0.00',
          multa: '0.00',
        },
        1,
        transaction
      );

      expect(nova.numero).toBe('000000001');
      expect(parseFloat(nova.valor!)).toBe(150.0);
      expect(nova.valorBaixa).toBeNull();
      expect(nova.justificativaCancelamento).toBeNull();

      const achada = await repo.FindById(
        { numero: '000000001', modelo: '01', serie: '01', codCliente, parcela: 1 },
        transaction
      );

      expect(achada?.codCliente).toBe(codCliente);
    });
  });

  it('ExisteDocumento retorna true quando já há conta com a mesma chave (numero/modelo/serie/cliente/parcela)', async () => {
    await withTestTransaction(async (transaction) => {
      const codCliente = await criarClienteDeTeste(transaction);
      const codFormaDePag = await criarFormaDePagamentoDeTeste(transaction);

      await repo.Create(
        {
          numero: '000009001',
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
        1,
        transaction
      );

      const existe = await repo.ExisteDocumento(
        { numero: '000009001', modelo: '01', serie: '01', codCliente, parcela: 1 },
        transaction
      );

      expect(existe).toBe(true);
    });
  });

  it('ExisteDocumento diferencia cliente e parcela: o mesmo número/modelo/série com outro cliente ou outra parcela é inédito', async () => {
    await withTestTransaction(async (transaction) => {
      const codCliente = await criarClienteDeTeste(transaction);
      const outroCliente = await criarClienteDeTeste(transaction);
      const codFormaDePag = await criarFormaDePagamentoDeTeste(transaction);

      const id = { numero: '000009002', modelo: '01', serie: '01', codCliente, parcela: 1 };

      await repo.Create(
        {
          ...id,
          codFormaDePag,
          dtVencimento: '2026-01-10',
          valor: '100.00',
          juro: '0.00',
          desconto: '0.00',
          multa: '0.00',
        },
        1,
        transaction
      );

      expect(await repo.ExisteDocumento(id, transaction)).toBe(true);
      expect(await repo.ExisteDocumento({ ...id, parcela: 2 }, transaction)).toBe(false);
      expect(await repo.ExisteDocumento({ ...id, codCliente: outroCliente }, transaction)).toBe(
        false
      );
    });
  });

  it('ExisteDocumento retorna false quando não há conta com a chave informada', async () => {
    await withTestTransaction(async (transaction) => {
      const existe = await repo.ExisteDocumento(
        { numero: '000009999', modelo: '01', serie: '01', codCliente: 999999, parcela: 1 },
        transaction
      );

      expect(existe).toBe(false);
    });
  });

  it('Cancelar define a justificativaCancelamento dentro da transação', async () => {
    await withTestTransaction(async (transaction) => {
      const codCliente = await criarClienteDeTeste(transaction);
      const codFormaDePag = await criarFormaDePagamentoDeTeste(transaction);
      const id: ContaAReceberId = {
        numero: '000000004',
        modelo: '01',
        serie: '01',
        codCliente,
        parcela: 1,
      };

      await repo.Create(
        {
          ...id,
          codCliente,
          codFormaDePag,
          dtVencimento: '2026-01-10',
          valor: '100.00',
          juro: '0.00',
          desconto: '0.00',
          multa: '0.00',
        },
        1,
        transaction
      );

      const cancelada = await repo.Cancelar(id, 'Venda desfeita pelo cliente', 1, transaction);

      expect(cancelada!.justificativaCancelamento).toBe('Venda desfeita pelo cliente');
      expect(cancelada!.isActive).toBe(false);
    });
  });

  it('List pagina por cursor composto (numero, modelo, serie, parcela)', async () => {
    await withTestTransaction(async (transaction) => {
      const codCliente = await criarClienteDeTeste(transaction);
      const codFormaDePag = await criarFormaDePagamentoDeTeste(transaction);

      const primeira = { numero: '000000006', modelo: '01', serie: '01', codCliente, parcela: 1 };
      const segunda = { numero: '000000007', modelo: '01', serie: '01', codCliente, parcela: 1 };

      await repo.Create(
        {
          ...primeira,
          codCliente,
          codFormaDePag,
          dtVencimento: '2026-01-10',
          valor: '100.00',
          juro: '0.00',
          desconto: '0.00',
          multa: '0.00',
        },
        1,
        transaction
      );
      await repo.Create(
        {
          ...segunda,
          codCliente,
          codFormaDePag,
          dtVencimento: '2026-01-10',
          valor: '200.00',
          juro: '0.00',
          desconto: '0.00',
          multa: '0.00',
        },
        1,
        transaction
      );

      const pagina = await repo.List(1, primeira, undefined, transaction);

      expect(pagina).toHaveLength(1);
      expect(pagina[0].numero).toBe(segunda.numero);
    });
  });

  it('List devolve o nome do cliente e a descrição da forma de pagamento (LEFT JOIN)', async () => {
    await withTestTransaction(async (transaction) => {
      const codCliente = await criarClienteDeTeste(transaction);
      const codFormaDePag = await criarFormaDePagamentoDeTeste(transaction);

      await repo.Create(
        {
          numero: '000000001',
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
        1,
        transaction
      );

      const [listada] = await repo.List(
        1,
        { numero: '000000001', modelo: '01', serie: '01', codCliente, parcela: 0 },
        undefined,
        transaction
      );

      expect(listada.codCliente).toBe(codCliente);
      expect(listada.cliente).toBe('CLIENTE DE TESTE');
      expect(listada.formaDePag).toBe('FORMA DE TESTE');
    });
  });

  it('Baixar grava a baixa de uma conta em aberto uma única vez', async () => {
    await withTestTransaction(async (transaction) => {
      const codCliente = await criarClienteDeTeste(transaction);
      const codFormaDePag = await criarFormaDePagamentoDeTeste(transaction);
      const id = { numero: '000000030', modelo: '01', serie: '01', codCliente, parcela: 1 };

      const criada = await repo.Create(
        {
          ...id,
          codFormaDePag,
          dtVencimento: '2026-01-10',
          valor: '100.00',
          juro: '0.00',
          desconto: '0.00',
          multa: '0.00',
        },
        1,
        transaction
      );
      expect(criada.dtBaixa).toBeNull();
      expect(criada.valorBaixa).toBeNull();

      const baixa = {
        dtBaixa: '2026-01-12',
        multa: '2.00',
        desconto: '0.00',
        valorBaixa: '102.00',
      };
      const baixada = await repo.Baixar(id, baixa, 1, transaction);

      expect(baixada).toMatchObject(baixa);
      expect(await repo.Baixar(id, baixa, 1, transaction)).toBeNull();
    });
  });
});
