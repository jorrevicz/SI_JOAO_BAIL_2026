import { describe, it, expect, afterAll } from 'vitest';
import type postgres from 'postgres';
import sql from '../../lib/db';
import withTestTransaction from '../helpers/db-helper';
import {
  criarClienteDeTeste,
  criarCondicaoDePagamentoDeTeste,
  criarFormaDePagamentoDeTeste,
  criarProdutoDeTeste,
} from '../helpers/fixtures';
import { VendasRepository } from '../../modules/vendas/vendas.repository';
import { ClientesRepository } from '../../modules/clientes/clientes.repository';
import { ProdutosRepository } from '../../modules/produtos/produtos.repository';

const repo = new VendasRepository();

async function CriarVenda(transaction: postgres.TransactionSql, numero: string) {
  const codCliente = await criarClienteDeTeste(transaction);
  const codCondDePag = await criarCondicaoDePagamentoDeTeste(transaction);
  const codFormaDePag = await criarFormaDePagamentoDeTeste(transaction);
  const codProduto = await criarProdutoDeTeste(transaction);
  const id = { numero, modelo: '55', serie: '01', codCliente };

  await transaction`
    INSERT INTO "Vendas" ( "numero", "modelo", "serie", "codCliente", "codCondDePag", "dtEmissao" )
    VALUES ( ${numero}, '55', '01', ${codCliente}, ${codCondDePag}, '2026-10-01' )
  `;
  await transaction`
    INSERT INTO "VendaProduto"
      ( "numero", "modelo", "serie", "codCliente", "codProduto", "quantidade", "valorUnitario", "unidade" )
    VALUES ( ${numero}, '55', '01', ${codCliente}, ${codProduto}, 2, 50, 'UN' )
  `;
  await transaction`
    INSERT INTO "VendaParcelas"
      ( "numero", "modelo", "serie", "codCliente", "numParcela", "codFormaDePag", "valor", "dtVencimento" )
    VALUES ( ${numero}, '55', '01', ${codCliente}, 1, ${codFormaDePag}, 100, '2026-11-01' )
  `;

  return { id, codProduto, codCondDePag };
}

describe('VendasRepository (rollback)', () => {
  afterAll(async () => {
    await sql.end();
  });

  it('FindById, ListItens e ListParcelas trazem a venda com as descrições', async () => {
    await withTestTransaction(async (transaction) => {
      const { id } = await CriarVenda(transaction, '070000001');

      const venda = await repo.FindById(id, transaction);
      expect(venda).toMatchObject({ ...id, dtEmissao: '2026-10-01', isActive: true });
      expect(venda?.cliente).toBeTruthy();

      const [item] = await repo.ListItens(id, transaction);
      expect(item).toMatchObject({ quantidade: 2, valorUnitario: '50.00' });
      expect(item.produto).toBeTruthy();

      const [parcela] = await repo.ListParcelas(id, transaction);
      expect(parcela).toMatchObject({ valor: '100.00', dtVencimento: '2026-11-01' });
      expect(parcela.formaDePag).toBeTruthy();
    });
  });

  it('List filtra por cliente e continua do cursor', async () => {
    await withTestTransaction(async (transaction) => {
      const { id } = await CriarVenda(transaction, '070000002');
      const filtros = { codCliente: id.codCliente };

      expect(await repo.List(10, undefined, filtros, transaction)).toHaveLength(1);
      expect(await repo.List(10, id, filtros, transaction)).toHaveLength(0);
    });
  });

  it('ExisteDocumento considera o documento usado por qualquer cliente', async () => {
    await withTestTransaction(async (transaction) => {
      const { id } = await CriarVenda(transaction, '070000003');

      expect(
        await repo.ExisteDocumento({ ...id, codCliente: id.codCliente + 1 }, transaction)
      ).toBe(true);
      expect(await repo.ExisteDocumento({ ...id, numero: '070000099' }, transaction)).toBe(false);
    });
  });

  it('cliente e produto com venda passam a ter dependentes (RN002)', async () => {
    await withTestTransaction(async (transaction) => {
      const { id, codProduto } = await CriarVenda(transaction, '070000004');

      expect(await new ClientesRepository().HasDependents(id.codCliente, transaction)).toBe(true);
      expect(await new ProdutosRepository().HasDependents(codProduto, transaction)).toBe(true);
    });
  });
});
