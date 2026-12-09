import type postgres from 'postgres';
import { AppError } from '../../shared/errors/AppError';
import { WithTransaction } from '../../shared/transaction/withTransaction';
import { DeCentavos, ParaCentavos } from '../compras/compras.calculo';
import { OrdensServicoRepository } from '../ordens-servico/ordensServico.repository';
import { SITUACAO_ODS } from '../ordens-servico/ordensServico.service';
import { ServicosOdSRepository } from '../servicos-ods/servicosOdS.repository';
import { SubstituirPecasOdSRepository } from '../substituir-pecas-ods/substituirPecasOdS.repository';
import { PecasRepository } from '../pecas/pecas.repository';
import { ServicosRepository } from '../servicos/servicos.repository';
import { ClientesRepository } from '../clientes/clientes.repository';
import { VendasRepository } from '../vendas/vendas.repository';
import type { VendaId, TipoVenda } from '../vendas/vendas.repository';
import { VendasService } from '../vendas/vendas.service';
import { ContasReceberRepository } from '../contas-receber/contasReceber.repository';
import type OrdemDeServicos from '../../db/types/public/OrdemDeServicos';
import type {
  FaturarOSInput,
  ParcelasFaturamentoInput,
  TipoFaturamento,
} from './faturamentoOS.schema';

interface ItemPecaFaturamento {
  codProduto: number;
  produto: string;
  quantidade: number;
  valorUnitario: string;
}

interface ItemServicoFaturamento {
  codServico: number;
  servico: string;
  quantidade: number;
  valorUnitario: string;
}

// Cada grupo da OS vira uma venda: peças → produtos (NF-e de saída); serviços → NFS-e.
const TIPO_VENDA: Record<TipoFaturamento, TipoVenda> = { pecas: 'produtos', servicos: 'servicos' };

const ROTULO: Record<TipoFaturamento, string> = { pecas: 'peças', servicos: 'serviços' };

/**
 * Faturamento, entrega e cancelamento da OS (Lote OS-C). A OS é faturada pelo módulo de
 * Vendas: até duas vendas vinculadas à OS (`numOdS`), uma das peças substituídas e uma dos
 * serviços executados, cada uma com sua nota e suas Contas a Receber. Itens e valores vêm da
 * OS; o usuário informa o documento fiscal e o pagamento.
 */
export class FaturamentoOSService {
  constructor(
    private readonly ordensRepo: OrdensServicoRepository = new OrdensServicoRepository(),
    private readonly servicosOdSRepo: ServicosOdSRepository = new ServicosOdSRepository(),
    private readonly substituicoesRepo: SubstituirPecasOdSRepository = new SubstituirPecasOdSRepository(),
    private readonly pecasRepo: PecasRepository = new PecasRepository(),
    private readonly servicosRepo: ServicosRepository = new ServicosRepository(),
    private readonly clientesRepo: ClientesRepository = new ClientesRepository(),
    private readonly vendasRepo: VendasRepository = new VendasRepository(),
    private readonly vendasService: VendasService = new VendasService(),
    private readonly contasReceberRepo: ContasReceberRepository = new ContasReceberRepository()
  ) {}

  /** O que a OS tem a faturar em cada grupo e a venda ativa que já o faturou, se houver. */
  async Previa(numOdS: number) {
    const os = await this.BuscarOS(numOdS);
    const cliente = await this.clientesRepo.FindById(os.codCliente);
    const [pecas, servicos, vendas] = await Promise.all([
      this.ItensPecas(numOdS),
      this.ItensServicos(numOdS),
      this.vendasRepo.List(100, undefined, { numOdS }),
    ]);

    const vendaDoGrupo = (tipo: TipoFaturamento) => {
      const venda = vendas.find(
        (candidata) => candidata.isActive && candidata.tipo === TIPO_VENDA[tipo]
      );

      return venda
        ? {
            numero: venda.numero,
            modelo: venda.modelo,
            serie: venda.serie,
            codCliente: venda.codCliente,
          }
        : null;
    };

    return {
      numOdS,
      situacao: os.situacao,
      codCliente: os.codCliente,
      cliente: cliente?.cliente ?? null,
      codCondDePag: cliente?.codCondDePag ?? null,
      pecas: { itens: pecas, total: Total(pecas), venda: vendaDoGrupo('pecas') },
      servicos: { itens: servicos, total: Total(servicos), venda: vendaDoGrupo('servicos') },
    };
  }

  /** Parcelas sugeridas pela condição sobre o total do grupo. Nada é gravado. */
  async GerarParcelas(numOdS: number, data: ParcelasFaturamentoInput) {
    await this.BuscarOS(numOdS);
    const itens = await this.ItensDoGrupo(numOdS, data.tipo);

    return this.vendasService.ParcelasDoTotal(data.codCondDePag, Total(itens), data.dtEmissao);
  }

  /**
   * Gera a venda de um grupo numa única transação (RNF06): venda, itens, nota, Contas a
   * Receber e, se for o último grupo pendente, a OS passa a "Faturada".
   */
  async Faturar(numOdS: number, data: FaturarOSInput, codUser: number) {
    const os = await this.BuscarOS(numOdS);
    this.AssertPodeFaturar(os);

    const itens = await this.ItensDoGrupo(numOdS, data.tipo);

    if (itens.length === 0) {
      throw new AppError(`A OS ${numOdS} não tem ${ROTULO[data.tipo]} a faturar.`, 400);
    }

    const vendas = await this.vendasRepo.List(100, undefined, { numOdS });

    if (vendas.some((venda) => venda.isActive && venda.tipo === TIPO_VENDA[data.tipo])) {
      throw new AppError(`Os ${ROTULO[data.tipo]} da OS ${numOdS} já foram faturados.`, 409);
    }

    const chave: VendaId = {
      numero: data.numero,
      modelo: data.modelo,
      serie: data.serie,
      codCliente: os.codCliente,
    };

    await this.vendasService.ValidarCabecalho(chave, {
      codTransp: data.tipo === 'pecas' ? data.codTransp : null,
      codCondDePag: data.codCondDePag,
      parcelas: data.parcelas,
    });

    await WithTransaction(async (transaction) => {
      await this.vendasService.Lancar(
        {
          cabecalho: {
            ...chave,
            codTransp: data.tipo === 'pecas' ? (data.codTransp ?? null) : null,
            codCondDePag: data.codCondDePag,
            dtEmissao: data.dtEmissao,
            dtSaida: data.tipo === 'pecas' ? (data.dtSaida ?? null) : null,
            frete: '0.00',
            seguro: '0.00',
            despesas: '0.00',
            numOdS,
          },
          produtos:
            data.tipo === 'pecas'
              ? (itens as ItemPecaFaturamento[]).map(
                  ({ codProduto, quantidade, valorUnitario }) => ({
                    codProduto,
                    quantidade,
                    desconto: '0.00',
                    valorUnitario,
                  })
                )
              : [],
          servicos:
            data.tipo === 'servicos'
              ? (itens as ItemServicoFaturamento[]).map(
                  ({ codServico, quantidade, valorUnitario }) => ({
                    codServico,
                    quantidade,
                    valorUnitario,
                  })
                )
              : [],
          parcelas: data.parcelas,
          nota: {
            fretePorConta: data.tipo === 'pecas' ? (data.fretePorConta ?? null) : null,
            infoCompl: data.infoCompl ?? null,
          },
        },
        codUser,
        transaction
      );

      await this.ConcluirSeFaturada(numOdS, codUser, transaction);
    });

    return this.Previa(numOdS);
  }

  /**
   * Entrega da OS faturada e quitada: registra quem retirou. Enquanto alguma parcela das
   * vendas da OS estiver a receber (sem baixa), o equipamento não é entregue (409).
   */
  async Entregar(numOdS: number, entreguePara: string, codUser: number) {
    const os = await this.BuscarOS(numOdS);

    if (os.situacao !== SITUACAO_ODS.FATURADA) {
      throw new AppError('Só uma OS faturada pode ser entregue.', 409);
    }

    const emAberto = await this.contasReceberRepo.ContarEmAbertoPorOS(numOdS);

    if (emAberto > 0) {
      throw new AppError(
        `A OS ${numOdS} tem ${emAberto} parcela(s) a receber sem baixa; registre o recebimento antes da entrega.`,
        409
      );
    }

    const entregue = await this.ordensRepo.RegistrarEntrega(
      numOdS,
      entreguePara,
      SITUACAO_ODS.ENTREGUE,
      codUser
    );

    if (!entregue) {
      throw new AppError('Ordem de Serviço não encontrada.', 404);
    }

    return entregue;
  }

  /**
   * Cancela a OS e, na mesma transação, as vendas geradas por ela (com notas, contas e
   * estorno do estoque). 409 se a OS já foi entregue ou cancelada, ou se alguma conta a
   * receber já foi baixada.
   */
  async CancelarOS(numOdS: number, justificativaCancelamento: string, codUser: number) {
    const os = await this.BuscarOS(numOdS);

    if (!os.isActive || os.situacao === SITUACAO_ODS.CANCELADA) {
      throw new AppError('Esta OS já foi cancelada.', 409);
    }

    if (os.situacao === SITUACAO_ODS.ENTREGUE) {
      throw new AppError('Uma OS já entregue não pode ser cancelada.', 409);
    }

    await WithTransaction(async (transaction) => {
      const vendas = await this.vendasRepo.List(100, undefined, { numOdS }, transaction);

      for (const venda of vendas.filter((candidata) => candidata.isActive)) {
        await this.vendasService.CancelarNaTransacao(
          {
            numero: venda.numero,
            modelo: venda.modelo,
            serie: venda.serie,
            codCliente: venda.codCliente,
          },
          justificativaCancelamento,
          codUser,
          transaction
        );
      }

      if (
        !(await this.ordensRepo.Cancelar(
          numOdS,
          justificativaCancelamento,
          SITUACAO_ODS.CANCELADA,
          codUser,
          transaction
        ))
      ) {
        throw new AppError('Esta OS já foi cancelada.', 409);
      }
    });
  }

  private async BuscarOS(numOdS: number): Promise<OrdemDeServicos> {
    const os = await this.ordensRepo.FindById(numOdS);

    if (!os) {
      throw new AppError('Ordem de Serviço não encontrada.', 404);
    }

    return os;
  }

  // Fatura-se só a OS executada (execução salva) e ainda não faturada.
  private AssertPodeFaturar(os: OrdemDeServicos) {
    if (!os.isActive || os.situacao === SITUACAO_ODS.CANCELADA) {
      throw new AppError('Uma OS cancelada não pode ser faturada.', 409);
    }

    if (os.situacao === SITUACAO_ODS.ENTREGUE || os.situacao === SITUACAO_ODS.FATURADA) {
      throw new AppError('Esta OS já foi faturada.', 409);
    }

    if (os.situacao !== SITUACAO_ODS.EXECUTADA) {
      throw new AppError('Registre a execução da OS antes de faturá-la.', 409);
    }
  }

  // A OS fica concluída quando todo grupo com itens tem uma venda ativa.
  private async ConcluirSeFaturada(
    numOdS: number,
    codUser: number,
    transaction: postgres.TransactionSql
  ) {
    const [pecas, servicos, vendas] = await Promise.all([
      this.substituicoesRepo.ListByOS(numOdS, transaction),
      this.servicosOdSRepo.ListByOS(numOdS, transaction),
      this.vendasRepo.List(100, undefined, { numOdS }, transaction),
    ]);
    const faturado = (tipo: TipoVenda) =>
      vendas.some((venda) => venda.isActive && venda.tipo === tipo);

    if (
      (pecas.length === 0 || faturado('produtos')) &&
      (servicos.length === 0 || faturado('servicos'))
    ) {
      await this.ordensRepo.AtualizarSituacao(numOdS, SITUACAO_ODS.FATURADA, codUser, transaction);
    }
  }

  private ItensDoGrupo(numOdS: number, tipo: TipoFaturamento) {
    return tipo === 'pecas' ? this.ItensPecas(numOdS) : this.ItensServicos(numOdS);
  }

  // Peças substituídas, vendidas como o produto vinculado e ao preço da OS. Peças distintas
  // do mesmo produto somam a quantidade, desde que com o mesmo preço.
  private async ItensPecas(numOdS: number): Promise<ItemPecaFaturamento[]> {
    const porProduto = new Map<number, ItemPecaFaturamento>();

    for (const substituicao of await this.substituicoesRepo.ListByOS(numOdS)) {
      const peca = await this.pecasRepo.FindById(substituicao.codPeca);

      if (!peca) {
        throw new AppError(`Peça ${substituicao.codPeca} não encontrada.`, 400);
      }

      const existente = porProduto.get(peca.codProduto);

      if (existente && existente.valorUnitario !== substituicao.vlrUnitarioPeca) {
        throw new AppError(
          `As peças do produto ${peca.produto} têm valores diferentes na OS; ` +
            'ajuste a substituição antes de faturar.',
          400
        );
      }

      porProduto.set(peca.codProduto, {
        codProduto: peca.codProduto,
        produto: peca.produto,
        quantidade: (existente?.quantidade ?? 0) + substituicao.qtdPeca,
        valorUnitario: substituicao.vlrUnitarioPeca,
      });
    }

    return [...porProduto.values()];
  }

  private async ItensServicos(numOdS: number): Promise<ItemServicoFaturamento[]> {
    const servicosOS = await this.servicosOdSRepo.ListByOS(numOdS);

    return Promise.all(
      servicosOS.map(async (servicoOS) => ({
        codServico: servicoOS.codServico,
        servico: (await this.servicosRepo.FindById(servicoOS.codServico))?.servico ?? '',
        quantidade: servicoOS.qtdServico,
        valorUnitario: servicoOS.vlrUnitario,
      }))
    );
  }
}

function Total(itens: { quantidade: number; valorUnitario: string }[]) {
  return DeCentavos(
    itens.reduce((soma, item) => soma + item.quantidade * ParaCentavos(item.valorUnitario), 0)
  );
}
