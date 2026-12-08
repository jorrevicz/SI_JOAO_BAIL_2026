import { describe, it, expect, afterAll } from 'vitest';
import sql from '../../lib/db';
import type postgres from 'postgres';
import withTestTransaction from '../helpers/db-helper';
import { criarCidadeDeTeste } from '../helpers/fixtures';
import { ServicosOdSRepository } from '../../modules/servicos-ods/servicosOdS.repository';
import { ServicosRepository } from '../../modules/servicos/servicos.repository';
import { FuncionariosRepository } from '../../modules/funcionarios/funcionarios.repository';
import { CargosRepository } from '../../modules/cargos/cargos.repository';
import { OrdensServicoRepository } from '../../modules/ordens-servico/ordensServico.repository';
import { AparelhosRepository } from '../../modules/aparelhos/aparelhos.repository';
import { ClientesRepository } from '../../modules/clientes/clientes.repository';
import { CondicoesPagamentoRepository } from '../../modules/condicoes-pagamento/condicoesPagamento.repository';

const repo = new ServicosOdSRepository();
const servicosRepo = new ServicosRepository();
const funcionariosRepo = new FuncionariosRepository();
const cargosRepo = new CargosRepository();
const osRepo = new OrdensServicoRepository();
const aparelhosRepo = new AparelhosRepository();
const clientesRepo = new ClientesRepository();
const condicoesRepo = new CondicoesPagamentoRepository();

async function CriarOSEServicoDeTeste(transaction: postgres.TransactionSql) {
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

  const cargo = await cargosRepo.Create({ cargo: 'Técnico' }, 1, transaction);
  const funcionario = await funcionariosRepo.Create(
    {
      codCidade: codCidade,
      codCargo: cargo.codCargo,
      funcionario: 'Ana Silva',
      funcFone: '19999999999',
    },
    1,
    transaction
  );
  const outroFuncionario = await funcionariosRepo.Create(
    {
      codCidade: codCidade,
      codCargo: cargo.codCargo,
      funcionario: 'Bruno Lima',
      funcFone: '19988887777',
    },
    1,
    transaction
  );
  const servico = await servicosRepo.Create(
    { servico: 'Formatação', valor: '150.00' },
    1,
    transaction
  );

  return { os, servico, funcionario, outroFuncionario };
}

describe('ServicosOdSRepository (rollback)', () => {
  afterAll(async () => {
    await sql.end();
  });

  it('Create grava o responsável da execução e ListByOS traz o nome dele', async () => {
    await withTestTransaction(async (transaction) => {
      const { os, servico, funcionario } = await CriarOSEServicoDeTeste(transaction);

      const linha = await repo.Create(
        os.numOdS,
        {
          codServico: servico.codServico,
          qtdServico: 2,
          codFuncionario: funcionario.codFuncionario,
        },
        1,
        transaction
      );

      expect(linha.qtdServico).toBe(2);
      expect(linha.codFuncionario).toBe(funcionario.codFuncionario);

      const lista = await repo.ListByOS(os.numOdS, transaction);
      expect(lista).toHaveLength(1);
      expect(lista[0].codServico).toBe(servico.codServico);
      expect(lista[0].codFuncionario).toBe(funcionario.codFuncionario);
      expect(lista[0].funcionario).toBe('Ana Silva');
    });
  });

  it('Update altera a quantidade e o responsável dentro da transação', async () => {
    await withTestTransaction(async (transaction) => {
      const { os, servico, funcionario, outroFuncionario } =
        await CriarOSEServicoDeTeste(transaction);

      await repo.Create(
        os.numOdS,
        {
          codServico: servico.codServico,
          qtdServico: 1,
          codFuncionario: funcionario.codFuncionario,
        },
        1,
        transaction
      );
      const atualizado = await repo.Update(
        os.numOdS,
        servico.codServico,
        {
          codServico: servico.codServico,
          qtdServico: 3,
          codFuncionario: outroFuncionario.codFuncionario,
        },
        1,
        transaction
      );

      expect(atualizado?.qtdServico).toBe(3);
      expect(atualizado?.codFuncionario).toBe(outroFuncionario.codFuncionario);
    });
  });

  it('o funcionário responsável por uma execução passa a ter dependentes (RN002)', async () => {
    await withTestTransaction(async (transaction) => {
      const { os, servico, funcionario, outroFuncionario } =
        await CriarOSEServicoDeTeste(transaction);

      await repo.Create(
        os.numOdS,
        {
          codServico: servico.codServico,
          qtdServico: 1,
          codFuncionario: funcionario.codFuncionario,
        },
        1,
        transaction
      );

      expect(await funcionariosRepo.HasDependents(funcionario.codFuncionario, transaction)).toBe(
        true
      );
      expect(
        await funcionariosRepo.HasDependents(outroFuncionario.codFuncionario, transaction)
      ).toBe(false);
    });
  });

  it('o valor unitário é copiado do catálogo e não acompanha mudanças posteriores', async () => {
    await withTestTransaction(async (transaction) => {
      const { os, servico, funcionario } = await CriarOSEServicoDeTeste(transaction);
      const item = {
        codServico: servico.codServico,
        qtdServico: 1,
        codFuncionario: funcionario.codFuncionario,
      };

      await repo.Create(os.numOdS, item, 1, transaction);
      await transaction`
        UPDATE "Servicos" SET "valor" = 999 WHERE "codServico" = ${servico.codServico}
      `;
      await repo.Update(os.numOdS, servico.codServico, { ...item, qtdServico: 2 }, 1, transaction);

      const [linha] = await repo.ListByOS(os.numOdS, transaction);
      expect(linha.vlrUnitario).toBe('150.00');
    });
  });

  it('Delete faz soft delete e a linha some de ListByOS', async () => {
    await withTestTransaction(async (transaction) => {
      const { os, servico, funcionario } = await CriarOSEServicoDeTeste(transaction);

      await repo.Create(
        os.numOdS,
        {
          codServico: servico.codServico,
          qtdServico: 1,
          codFuncionario: funcionario.codFuncionario,
        },
        1,
        transaction
      );
      await repo.Delete(os.numOdS, servico.codServico, 1, transaction);

      const lista = await repo.ListByOS(os.numOdS, transaction);
      expect(lista).toHaveLength(0);
    });
  });

  it('Create reativa o serviço removido, com o preço atual do catálogo', async () => {
    await withTestTransaction(async (transaction) => {
      const { os, servico, funcionario, outroFuncionario } =
        await CriarOSEServicoDeTeste(transaction);
      const item = {
        codServico: servico.codServico,
        qtdServico: 1,
        codFuncionario: funcionario.codFuncionario,
      };

      await repo.Create(os.numOdS, item, 1, transaction);
      await repo.Delete(os.numOdS, servico.codServico, 1, transaction);
      await transaction`
        UPDATE "Servicos" SET "valor" = 200 WHERE "codServico" = ${servico.codServico}
      `;
      await repo.Create(
        os.numOdS,
        { ...item, qtdServico: 2, codFuncionario: outroFuncionario.codFuncionario },
        1,
        transaction
      );

      const lista = await repo.ListByOS(os.numOdS, transaction);
      expect(lista).toHaveLength(1);
      expect(lista[0].qtdServico).toBe(2);
      expect(lista[0].codFuncionario).toBe(outroFuncionario.codFuncionario);
      expect(lista[0].vlrUnitario).toBe('200.00');
    });
  });
});
