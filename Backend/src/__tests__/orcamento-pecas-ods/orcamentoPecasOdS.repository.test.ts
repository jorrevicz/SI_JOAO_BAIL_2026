import { describe, it, expect, afterAll } from 'vitest';
import sql from '../../lib/db';
import type postgres from 'postgres';
import withTestTransaction from '../helpers/db-helper';
import { criarCidadeDeTeste, criarProdutoDeTeste } from '../helpers/fixtures';
import { OrcamentoPecasOdSRepository } from '../../modules/orcamento-pecas-ods/orcamentoPecasOdS.repository';
import { PecasRepository } from '../../modules/pecas/pecas.repository';
import { OrdensServicoRepository } from '../../modules/ordens-servico/ordensServico.repository';
import { AparelhosRepository } from '../../modules/aparelhos/aparelhos.repository';
import { ClientesRepository } from '../../modules/clientes/clientes.repository';
import { CondicoesPagamentoRepository } from '../../modules/condicoes-pagamento/condicoesPagamento.repository';

const repo = new OrcamentoPecasOdSRepository();
const pecasRepo = new PecasRepository();
const osRepo = new OrdensServicoRepository();
const aparelhosRepo = new AparelhosRepository();
const clientesRepo = new ClientesRepository();
const condicoesRepo = new CondicoesPagamentoRepository();

async function CriarOSEPecaDeTeste(transaction: postgres.TransactionSql) {
  const codCidade = await criarCidadeDeTeste(transaction);
  const condicao = await condicoesRepo.Create(
    { descricao: 'À Vista', juroCondPag: 0, multaCondPag: 0, descontoCondPag: 0, parcelas: [] },
    1,
    transaction
  );
  const cliente = await clientesRepo.Create(
    {
      tipoPessoa: 'FISICA',
      cliente: 'Cliente Teste',
      codCidade: codCidade,
      codCondDePag: condicao.codCondDePag,
      enderecoCl: 'Rua X',
      bairroCl: 'Centro',
      cepCl: '13000000',
      foneCl: '19999999999',
    } as never,
    1,
    transaction
  );
  const aparelho = await aparelhosRepo.Create(
    { modelo: 'Inspiron 15', voltagem: 'Bivolt', garantia: '12 meses' },
    1,
    transaction
  );
  const os = await osRepo.Create(
    {
      codCliente: cliente.codCliente,
      atendente: 'Ana',
      defeito: 'Não liga',
      tipoOdS: 'Garantia',
      codAparelho: aparelho.codAparelho,
    },
    1,
    transaction
  );
  const codProduto = await criarProdutoDeTeste(transaction);
  const peca = await pecasRepo.Create({ peca: 'Placa-mãe', codProduto }, 1, transaction);

  return { os, peca };
}

describe('OrcamentoPecasOdSRepository (rollback)', () => {
  afterAll(async () => {
    await sql.end();
  });

  it('Create insere com aprovado=false por padrão e FindOne recupera dentro da transação', async () => {
    await withTestTransaction(async (transaction) => {
      const { os, peca } = await CriarOSEPecaDeTeste(transaction);

      const linha = await repo.Create(
        os.numOdS,
        { codPeca: peca.codPeca, vlrPv: '89.90', aprovado: false },
        1,
        transaction
      );

      expect(linha.vlrPv).toBe('89.90');
      expect(linha.aprovado).toBe(false);

      const achado = await repo.FindOne(os.numOdS, peca.codPeca, transaction);
      expect(achado?.vlrPv).toBe('89.90');
    });
  });

  it('Aprovar marca aprovado=true dentro da transação', async () => {
    await withTestTransaction(async (transaction) => {
      const { os, peca } = await CriarOSEPecaDeTeste(transaction);

      await repo.Create(
        os.numOdS,
        { codPeca: peca.codPeca, vlrPv: '89.90', aprovado: false },
        1,
        transaction
      );
      const aprovado = await repo.Aprovar(os.numOdS, peca.codPeca, 1, transaction);

      expect(aprovado?.aprovado).toBe(true);
    });
  });

  it('Delete (reprovação) faz soft delete e a linha some de ListByOS', async () => {
    await withTestTransaction(async (transaction) => {
      const { os, peca } = await CriarOSEPecaDeTeste(transaction);

      await repo.Create(
        os.numOdS,
        { codPeca: peca.codPeca, vlrPv: '89.90', aprovado: false },
        1,
        transaction
      );
      await repo.Delete(os.numOdS, peca.codPeca, 1, transaction);

      const lista = await repo.ListByOS(os.numOdS, transaction);
      expect(lista).toHaveLength(0);
    });
  });

  it('Create de peça reprovada a reativa com o novo valor e pendente de aprovação', async () => {
    await withTestTransaction(async (transaction) => {
      const { os, peca } = await CriarOSEPecaDeTeste(transaction);

      await repo.Create(
        os.numOdS,
        { codPeca: peca.codPeca, vlrPv: '89.90', aprovado: false },
        1,
        transaction
      );
      await repo.Aprovar(os.numOdS, peca.codPeca, 1, transaction);
      await repo.Delete(os.numOdS, peca.codPeca, 1, transaction);

      // O cliente reprovou e depois a peça foi orçada de novo no diagnóstico.
      const reorcada = await repo.Create(
        os.numOdS,
        { codPeca: peca.codPeca, vlrPv: '99.90', aprovado: false },
        1,
        transaction
      );

      expect(reorcada.isActive).toBe(true);
      expect(reorcada.vlrPv).toBe('99.90');
      expect(reorcada.aprovado).toBe(false);

      const lista = await repo.ListByOS(os.numOdS, transaction);
      expect(lista).toHaveLength(1);
    });
  });

  it('Create e Update gravam a aprovação marcada no diagnóstico', async () => {
    await withTestTransaction(async (transaction) => {
      const { os, peca } = await CriarOSEPecaDeTeste(transaction);

      const criada = await repo.Create(
        os.numOdS,
        { codPeca: peca.codPeca, vlrPv: '89.90', aprovado: true },
        1,
        transaction
      );
      expect(criada.aprovado).toBe(true);

      const desmarcada = await repo.Update(
        os.numOdS,
        peca.codPeca,
        { codPeca: peca.codPeca, vlrPv: '89.90', aprovado: false },
        1,
        transaction
      );
      expect(desmarcada?.aprovado).toBe(false);
    });
  });
});
