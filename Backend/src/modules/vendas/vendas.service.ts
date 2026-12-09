import type postgres from 'postgres';
import { AppError } from '../../shared/errors/AppError';
import { WithTransaction } from '../../shared/transaction/withTransaction';
import { ValidarDocumentoFiscalInexistente } from '../../shared/documento-fiscal/documentoFiscal.service';
import {
  CalcularCompra,
  CalcularParcelamento,
  ParaCentavos,
  DeCentavos,
} from '../compras/compras.calculo';
import type { CompraEntrada } from '../compras/compras.calculo';
import { ClientesRepository } from '../clientes/clientes.repository';
import { TransportadorasRepository } from '../transportadoras/transportadoras.repository';
import { CondicoesPagamentoRepository } from '../condicoes-pagamento/condicoesPagamento.repository';
import { ProdutosRepository } from '../produtos/produtos.repository';
import { ParcelasRepository } from '../parcelas/parcelas.repository';
import { FormasPagamentoRepository } from '../formas-pagamento/formasPagamento.repository';
import { ContasReceberService } from '../contas-receber/contasReceber.service';
import { NotasFiscaisSaidaRepository } from '../notas-fiscais/notasFiscaisSaida.repository';
import { NotasFiscaisServicoRepository } from '../notas-fiscais/notasFiscaisServico.repository';
import { OrdensServicoRepository } from '../ordens-servico/ordensServico.repository';
import { SITUACAO_ODS } from '../ordens-servico/ordensServico.service';
import type Produtos from '../../db/types/public/Produtos';
import { VendasRepository } from './vendas.repository';
import type {
  VendaId,
  FiltrosVenda,
  CabecalhoVenda,
  ItemServicoVendaGravacao,
  VendaItem,
  VendaItemServico,
} from './vendas.repository';
import type { ParcelaCompraInput } from '../compras/compras.schema';
import type { CreateVendaInput, SimularVendaInput, GerarParcelasVendaInput } from './vendas.schema';

// Item de produto do pedido. O preço vem do cadastro, exceto no faturamento da OS, em que vem
// da própria OS (`valorUnitario`, o valor combinado com o cliente).
type ItemPedido = SimularVendaInput['itens'][number] & { valorUnitario?: string };

/**
 * Dados de um lançamento de venda já validados. Uma venda tem só produtos (gera NF-e de saída
 * e baixa o estoque) ou só serviços (gera NFS-e).
 */
export interface LancamentoVenda {
  cabecalho: CabecalhoVenda;
  produtos: ItemPedido[];
  servicos: ItemServicoVendaGravacao[];
  parcelas: ParcelaCompraInput[];
  nota: { fretePorConta: string | null; infoCompl: string | null };
}

type DadosParcelamento = Pick<CreateVendaInput, 'codCondDePag' | 'dtEmissao' | 'parcelas'>;

export class VendasService {
  constructor(
    private readonly repo: VendasRepository = new VendasRepository(),
    private readonly clientesRepo: ClientesRepository = new ClientesRepository(),
    private readonly transportadorasRepo: TransportadorasRepository = new TransportadorasRepository(),
    private readonly condicoesRepo: CondicoesPagamentoRepository = new CondicoesPagamentoRepository(),
    private readonly produtosRepo: ProdutosRepository = new ProdutosRepository(),
    private readonly parcelasCondicaoRepo: ParcelasRepository = new ParcelasRepository(),
    private readonly formasPagamentoRepo: FormasPagamentoRepository = new FormasPagamentoRepository(),
    private readonly contasReceberService: ContasReceberService = new ContasReceberService(),
    private readonly notasRepo: NotasFiscaisSaidaRepository = new NotasFiscaisSaidaRepository(),
    private readonly notasServicoRepo: NotasFiscaisServicoRepository = new NotasFiscaisServicoRepository(),
    private readonly ordensServicoRepo: OrdensServicoRepository = new OrdensServicoRepository()
  ) {}

  async ListVendas(limit = 50, afterCursor?: VendaId, filtros: FiltrosVenda = {}) {
    const vendas = await this.repo.List(limit, afterCursor, filtros);

    return Promise.all(
      vendas.map(async (venda) => ({
        ...venda,
        vlrTotal:
          venda.tipo === 'servicos'
            ? TotalServicos(await this.repo.ListServicos(venda))
            : this.CalcularTotal(venda, await this.repo.ListItens(venda)),
      }))
    );
  }

  async FindVenda(id: VendaId, transaction?: postgres.TransactionSql) {
    const venda = await this.repo.FindById(id, transaction);

    if (!venda) {
      throw new AppError('Venda não encontrada.', 404);
    }

    const parcelas = await this.repo.ListParcelas(id, transaction);

    if (venda.tipo === 'servicos') {
      const servicos = await this.repo.ListServicos(id, transaction);

      return {
        ...venda,
        vlrTotal: TotalServicos(servicos),
        totalProdutos: '0.00',
        totalDescontos: '0.00',
        itens: [] as (VendaItem & { valorLiquido: string })[],
        servicos: servicos.map((servico) => ({
          ...servico,
          valorTotal: TotalServicos([servico]),
        })),
        parcelas,
        notaFiscal: null,
        notaServico: await this.notasServicoRepo.FindByVenda(id, transaction),
      };
    }

    const itens = await this.repo.ListItens(id, transaction);
    const { frete, seguro, despesas } = venda;
    const calculo = CalcularCompra({ frete, seguro, despesas, itens });

    return {
      ...venda,
      vlrTotal: calculo.vlrTotal,
      totalProdutos: calculo.totalProdutos,
      totalDescontos: calculo.totalDescontos,
      itens: itens.map((item, indice) => ({
        ...item,
        valorLiquido: calculo.itens[indice].valorLiquido,
      })),
      servicos: [] as (VendaItemServico & { valorTotal: string })[],
      parcelas,
      notaFiscal: await this.notasRepo.FindByVenda(id, transaction),
      notaServico: null,
    };
  }

  /** Listagem das NFS-e (notas de serviço); o total sai dos serviços da venda. */
  async ListNotasServico(limit = 50, filtros: FiltrosVenda = {}) {
    const notas = await this.notasServicoRepo.List(limit, filtros);

    return Promise.all(
      notas.map(async (nota) => ({
        ...nota,
        vlrTotalNota: TotalServicos(await this.repo.ListServicos(nota)),
      }))
    );
  }

  /** Listagem das NF-e de saída; o total não é coluna e sai dos itens da venda. */
  async ListNotasSaida(limit = 50, filtros: FiltrosVenda = {}) {
    const notas = await this.notasRepo.List(limit, filtros);

    return Promise.all(
      notas.map(async (nota) => ({
        ...nota,
        vlrTotalNota: this.CalcularTotal(nota, await this.repo.ListItens(nota)),
      }))
    );
  }

  // A chave é validada antes de o formulário liberar os demais campos, como na compra.
  async ValidarChave(chave: VendaId) {
    await ValidarDocumentoFiscalInexistente(chave, (chaveConsultada) =>
      this.repo.ExisteDocumento(chaveConsultada)
    );

    return { valido: true };
  }

  /** Prévia dos totais com o preço do cadastro e o estoque resultante. Nada é gravado. */
  async SimularVenda(data: SimularVendaInput) {
    const produtos: Produtos[] = [];

    for (const item of data.itens) {
      const produto = await this.produtosRepo.FindById(item.codProduto);

      if (!produto) {
        throw new AppError(`Produto ${item.codProduto} não existe.`, 400);
      }

      produtos.push(produto);
    }

    const itens = data.itens.map((item, indice) => this.ItemComPreco(item, produtos[indice]));
    const calculo = CalcularCompra({ ...data, itens });

    return {
      totalProdutos: calculo.totalProdutos,
      totalDescontos: calculo.totalDescontos,
      totalQuantidade: calculo.totalQuantidade,
      vlrTotal: calculo.vlrTotal,
      itens: itens.map((item, indice) => ({
        ...item,
        valorLiquido: calculo.itens[indice].valorLiquido,
        produto: produtos[indice].produto,
        estoqueAtual: produtos[indice].estoque,
        estoqueResultante: (produtos[indice].estoque ?? 0) - item.quantidade,
      })),
    };
  }

  /** Parcelas sugeridas pela condição de pagamento, sobre o total calculado aqui. */
  async GerarParcelas(data: GerarParcelasVendaInput) {
    const condicao = await this.condicoesRepo.FindById(data.codCondDePag);

    if (!condicao) {
      throw new AppError('Condição de pagamento informada não existe.', 400);
    }

    const { vlrTotal } = await this.SimularVenda(data);

    return this.ParcelasDoTotal(data.codCondDePag, vlrTotal, data.dtEmissao);
  }

  /** Parcelas sugeridas pela condição sobre um total já calculado (ex.: o faturamento da OS). */
  async ParcelasDoTotal(codCondDePag: number, vlrTotal: string, dtEmissao: string) {
    const condicao = await this.condicoesRepo.FindById(codCondDePag);

    if (!condicao) {
      throw new AppError('Condição de pagamento informada não existe.', 400);
    }

    return {
      vlrTotal,
      ...(await this.Parcelamento(codCondDePag, condicao.juroCondPag, vlrTotal, dtEmissao)),
    };
  }

  /**
   * A venda nasce lançada: numa única transação (RNF06) baixa o estoque e
   * grava cabeçalho, itens, parcelas, NF-e de saída e as Contas a Receber em aberto. Preço e
   * unidade vêm do produto, travado (`FOR UPDATE`) durante o lançamento.
   */
  async CreateVenda(data: CreateVendaInput, codUser: number) {
    const chave: VendaId = {
      numero: data.numero,
      modelo: data.modelo,
      serie: data.serie,
      codCliente: data.codCliente,
    };

    await this.ValidarCabecalho(chave, data);

    await WithTransaction((transaction) =>
      this.Lancar(
        {
          cabecalho: { ...data, numOdS: null },
          produtos: data.itens,
          servicos: [],
          parcelas: data.parcelas,
          nota: { fretePorConta: data.fretePorConta, infoCompl: data.infoCompl ?? null },
        },
        codUser,
        transaction
      )
    );

    return this.FindVenda(chave);
  }

  /** Chave inédita e referências existentes; feito antes de abrir a transação do lançamento. */
  async ValidarCabecalho(
    chave: VendaId,
    data: Pick<CreateVendaInput, 'codTransp' | 'codCondDePag' | 'parcelas'>
  ) {
    await this.ValidarChave(chave);
    await this.AssertReferencias({ ...data, codCliente: chave.codCliente });
  }

  /**
   * Grava o lançamento dentro da transação recebida — usado pela venda avulsa e pelo
   * faturamento da OS. Produtos baixam o estoque e geram NF-e de saída; serviços geram NFS-e.
   * Devolve o total à vista da venda.
   */
  async Lancar(lancamento: LancamentoVenda, codUser: number, transaction: postgres.TransactionSql) {
    const { cabecalho, produtos, servicos, parcelas, nota } = lancamento;
    const chave: VendaId = {
      numero: cabecalho.numero,
      modelo: cabecalho.modelo,
      serie: cabecalho.serie,
      codCliente: cabecalho.codCliente,
    };

    if (produtos.length > 0 === servicos.length > 0) {
      throw new AppError('A venda deve ter só produtos ou só serviços.', 400);
    }

    const itens =
      produtos.length > 0 ? await this.BaixarEstoque(produtos, codUser, transaction) : [];
    const vlrTotal =
      produtos.length > 0
        ? CalcularCompra({ ...cabecalho, itens }).vlrTotal
        : TotalServicos(servicos);

    await this.AssertSomaParcelas({ ...cabecalho, parcelas }, vlrTotal);

    await this.repo.Create(cabecalho, codUser, transaction);

    for (const item of itens) {
      await this.repo.CreateItem(chave, item, codUser, transaction);
    }

    for (const servico of servicos) {
      await this.repo.CreateServico(chave, servico, codUser, transaction);
    }

    for (const parcela of parcelas) {
      await this.repo.CreateParcela(chave, parcela, codUser, transaction);
    }

    if (itens.length > 0) {
      await this.notasRepo.Create(
        chave,
        {
          dhEmiNfe: cabecalho.dtEmissao,
          dhSaiNfe: cabecalho.dtSaida ?? null,
          fretePorConta: nota.fretePorConta ?? '',
          infoCompl: nota.infoCompl,
        },
        codUser,
        transaction
      );

      for (const { codProduto, quantidade, valorUnitario, desconto } of itens) {
        await this.notasRepo.CreateItem(
          chave,
          { codProduto, quantidade, valorUnitario, desconto },
          codUser,
          transaction
        );
      }
    } else {
      await this.notasServicoRepo.Create(
        chave,
        { dtEmissao: cabecalho.dtEmissao, infoCompl: nota.infoCompl },
        codUser,
        transaction
      );

      for (const servico of servicos) {
        await this.notasServicoRepo.CreateItem(chave, servico, codUser, transaction);
      }
    }

    await this.contasReceberService.CreateRecebimentosPorVenda(
      chave,
      vlrTotal,
      codUser,
      transaction
    );

    return vlrTotal;
  }

  /**
   * Cancela a venda (soft delete) e, na mesma transação, as contas a receber (409 se alguma já
   * foi recebida) e a nota, devolvendo os itens ao estoque. O custo médio não muda, pois a
   * saída também não o alterou. Venda de uma OS faturada devolve a OS a "Executada" (pode
   * ser faturada de novo); de OS entregue não pode ser cancelada.
   */
  async CancelarVenda(id: VendaId, justificativaCancelamento: string, codUser: number) {
    const venda = await this.repo.FindById(id);

    if (!venda) {
      throw new AppError('Venda não encontrada.', 404);
    }

    if (venda.justificativaCancelamento != null) {
      throw new AppError('Esta venda já foi cancelada.', 409);
    }

    const os = venda.numOdS ? await this.ordensServicoRepo.FindById(venda.numOdS) : null;

    if (os?.situacao === SITUACAO_ODS.ENTREGUE) {
      throw new AppError(
        `A OS ${os.numOdS} desta venda já foi entregue; a venda não pode ser cancelada.`,
        409
      );
    }

    await WithTransaction(async (transaction) => {
      await this.CancelarNaTransacao(id, justificativaCancelamento, codUser, transaction);

      if (os?.situacao === SITUACAO_ODS.FATURADA) {
        await this.ordensServicoRepo.AtualizarSituacao(
          os.numOdS,
          SITUACAO_ODS.EXECUTADA,
          codUser,
          transaction
        );
      }
    });

    return this.FindVenda(id);
  }

  /** Cancelamento dentro de uma transação já aberta (venda avulsa ou cancelamento da OS). */
  async CancelarNaTransacao(
    id: VendaId,
    justificativaCancelamento: string,
    codUser: number,
    transaction: postgres.TransactionSql
  ) {
    if (!(await this.repo.Cancelar(id, justificativaCancelamento, codUser, transaction))) {
      throw new AppError('Esta venda já foi cancelada.', 409);
    }

    await this.contasReceberService.CancelarContasDaVenda(
      id,
      justificativaCancelamento,
      codUser,
      transaction
    );
    await this.notasRepo.Cancelar(id, justificativaCancelamento, codUser, transaction);
    await this.notasServicoRepo.Cancelar(id, justificativaCancelamento, codUser, transaction);

    // Mesma ordem de travamento do lançamento.
    const itens = (await this.repo.ListItens(id, transaction)).sort(
      (primeiro, segundo) => primeiro.codProduto - segundo.codProduto
    );

    for (const item of itens) {
      const produto = await this.produtosRepo.FindByIdForUpdate(item.codProduto, transaction);

      if (!produto) {
        throw new AppError(
          `O produto ${item.codProduto} não está ativo; a venda não pode ser cancelada.`,
          409
        );
      }

      await this.produtosRepo.AtualizarEstoqueCusto(
        item.codProduto,
        {
          estoque: (produto.estoque ?? 0) + item.quantidade,
          custoMedioProd: produto.custoMedioProd,
          custoProd: produto.custoProd,
        },
        codUser,
        transaction
      );
    }
  }

  // Baixa o estoque item a item (409 se insuficiente) e devolve os itens a gravar. Os
  // produtos são travados em ordem de código para dois lançamentos não se bloquearem.
  private async BaixarEstoque(
    itens: ItemPedido[],
    codUser: number,
    transaction: postgres.TransactionSql
  ) {
    const gravacao = [];
    const ordenados = [...itens].sort(
      (primeiro, segundo) => primeiro.codProduto - segundo.codProduto
    );

    for (const item of ordenados) {
      const produto = await this.produtosRepo.FindByIdForUpdate(item.codProduto, transaction);

      if (!produto) {
        throw new AppError(
          `O produto ${item.codProduto} não está ativo; a venda não pode ser lançada.`,
          409
        );
      }

      const itemComPreco = this.ItemComPreco(item, produto);
      const estoque = (produto.estoque ?? 0) - item.quantidade;

      if (estoque < 0) {
        throw new AppError(
          `Estoque insuficiente do produto ${produto.produto} (disponível: ${produto.estoque ?? 0}).`,
          409
        );
      }

      // A saída não altera o custo médio.
      await this.produtosRepo.AtualizarEstoqueCusto(
        item.codProduto,
        { estoque, custoMedioProd: produto.custoMedioProd, custoProd: produto.custoProd },
        codUser,
        transaction
      );

      gravacao.push({ ...itemComPreco, unidade: produto.undProduto });
    }

    return gravacao;
  }

  // Preço travado no cadastro: sem `precoVenda` o produto não pode ser vendido. No
  // faturamento da OS o preço é o da própria OS (`item.valorUnitario`).
  private ItemComPreco(item: ItemPedido, produto: Produtos) {
    const preco = item.valorUnitario ?? produto.precoVenda;

    if (Number(preco ?? 0) <= 0) {
      throw new AppError(`O produto ${produto.produto} não tem preço de venda cadastrado.`, 400);
    }

    if (ParaCentavos(item.desconto) >= ParaCentavos(preco!)) {
      throw new AppError(
        `O desconto do produto ${produto.produto} deve ser menor que o preço de venda.`,
        400
      );
    }

    return {
      codProduto: item.codProduto,
      quantidade: item.quantidade,
      valorUnitario: preco!,
      desconto: item.desconto,
    };
  }

  private async Parcelamento(
    codCondDePag: number,
    juroCondPag: string | null | undefined,
    vlrTotal: string,
    dtEmissao: string
  ) {
    const parcelasCondicao = await this.parcelasCondicaoRepo.List(100, 0, codCondDePag);

    if (parcelasCondicao.length === 0) {
      throw new AppError('A condição de pagamento não possui parcelas cadastradas.', 400);
    }

    return CalcularParcelamento(vlrTotal, parcelasCondicao, dtEmissao, juroCondPag ?? '0');
  }

  // A soma das parcelas fecha no total a prazo (vlrTotal + juros da condição).
  private async AssertSomaParcelas(data: DadosParcelamento, vlrTotal: string) {
    const condicao = await this.condicoesRepo.FindById(data.codCondDePag);
    const totalAPrazo =
      Number(condicao?.juroCondPag ?? 0) > 0
        ? (
            await this.Parcelamento(
              data.codCondDePag,
              condicao!.juroCondPag,
              vlrTotal,
              data.dtEmissao
            )
          ).totalAPrazo
        : vlrTotal;

    const soma = data.parcelas.reduce((total, parcela) => total + ParaCentavos(parcela.valor), 0);

    if (soma !== ParaCentavos(totalAPrazo)) {
      throw new AppError(
        `A soma das parcelas (R$ ${DeCentavos(soma)}) deve ser igual ao total a prazo da venda ` +
          `(R$ ${totalAPrazo}).`,
        400
      );
    }
  }

  private async AssertReferencias(
    data: Pick<CreateVendaInput, 'codCliente' | 'codTransp' | 'codCondDePag' | 'parcelas'>
  ) {
    if (!(await this.clientesRepo.FindById(data.codCliente))) {
      throw new AppError('Cliente informado não existe.', 400);
    }

    if (data.codTransp && !(await this.transportadorasRepo.FindById(data.codTransp))) {
      throw new AppError('Transportadora informada não existe.', 400);
    }

    if (!(await this.condicoesRepo.FindById(data.codCondDePag))) {
      throw new AppError('Condição de pagamento informada não existe.', 400);
    }

    for (const parcela of data.parcelas) {
      if (!(await this.formasPagamentoRepo.FindById(parcela.codFormaDePag))) {
        throw new AppError(`Forma de pagamento ${parcela.codFormaDePag} não existe.`, 400);
      }
    }
  }

  // Não é coluna (3FN). Mesma regra de total da compra: produtos + frete + seguro + despesas.
  private CalcularTotal(
    venda: Pick<CompraEntrada, 'frete' | 'seguro' | 'despesas'>,
    itens: CompraEntrada['itens']
  ) {
    const { frete, seguro, despesas } = venda;

    return CalcularCompra({ frete, seguro, despesas, itens }).vlrTotal;
  }
}

// Total dos serviços (sem desconto, frete ou despesas), em centavos inteiros.
function TotalServicos(servicos: { quantidade: number; valorUnitario: string }[]) {
  return DeCentavos(
    servicos.reduce(
      (soma, servico) => soma + servico.quantidade * ParaCentavos(servico.valorUnitario),
      0
    )
  );
}
