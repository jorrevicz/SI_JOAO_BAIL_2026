import type postgres from 'postgres';
import {
  ComVlrTotal,
  CalcularVlrTotalConta,
  CalcularEncargosBaixa,
} from '../../shared/conta/contaTotal';
import type { ValoresConta, SituacaoBaixa } from '../../shared/conta/contaTotal';
import { AppError } from '../../shared/errors/AppError';
import { ContasPagamentoRepository } from './contasPagamento.repository';
import type { ContaAPagarId } from './contasPagamento.repository';
import { FornecedoresRepository } from '../fornecedores/fornecedores.repository';
import { FormasPagamentoRepository } from '../formas-pagamento/formasPagamento.repository';
import { ComprasRepository } from '../compras/compras.repository';
import type { CompraId } from '../compras/compras.repository';
import { CondicoesPagamentoRepository } from '../condicoes-pagamento/condicoesPagamento.repository';
import type ContasAPagar from '../../db/types/public/ContasAPagar';
import { ValidarDocumentoFiscalInexistente } from '../../shared/documento-fiscal/documentoFiscal.service';
import type { ChaveContaAPagar, CreateContasAPAgarInput } from './contasPagamento.schema';
import { ParaContaInput } from './contasPagamento.parcelas';
import { DecomporParcelasPrice } from '../compras/compras.calculo';

export class ContasPagamentoService {
  constructor(
    private readonly repo: ContasPagamentoRepository = new ContasPagamentoRepository(),
    private readonly fornecedoresRepo: FornecedoresRepository = new FornecedoresRepository(),
    private readonly formasRepo: FormasPagamentoRepository = new FormasPagamentoRepository(),
    private readonly comprasRepo: ComprasRepository = new ComprasRepository(),
    private readonly condicoesRepo: CondicoesPagamentoRepository = new CondicoesPagamentoRepository()
  ) {}

  async ListContas(limit = 50, afterCursor?: ContaAPagarId) {
    return (await this.repo.List(limit, afterCursor)).map(ComVlrTotal);
  }

  async FindConta(id: ContaAPagarId) {
    const conta = await this.repo.FindById(id);

    if (!conta) {
      throw new AppError('Conta a pagar não encontrada.', 404);
    }

    return ComVlrTotal(conta);
  }

  // Prévia para o formulário: nada é gravado e o Frontend não faz a conta.
  CalcularTotal(valores: ValoresConta) {
    return { vlrTotal: CalcularVlrTotalConta(valores) };
  }

  async CreateConta(data: CreateContasAPAgarInput, codUser: number) {
    const fornecedor = await this.fornecedoresRepo.FindById(data.codFornecedor);

    if (!fornecedor) {
      throw new AppError('Fornecedor informado não existe.', 400);
    }

    const forma = await this.formasRepo.FindById(data.codFormaDePag);

    if (!forma) {
      throw new AppError('Forma de pagamento informada não existe.', 400);
    }

    await ValidarDocumentoFiscalInexistente(
      {
        numero: data.numero,
        modelo: data.modelo,
        serie: data.serie,
        codFornecedor: data.codFornecedor,
        parcela: data.parcela,
      },
      (chave) => this.repo.ExisteDocumento(chave)
    );

    return ComVlrTotal(await this.repo.Create(data, codUser));
  }

  /**
   * Prévia da baixa para o formulário (nada é gravado): multa ou desconto que a data
   * informada geraria, o valor total da baixa e a diferença sobre o valor da parcela.
   * 404 se a conta não existe; 409 se ela está cancelada ou já foi baixada.
   */
  async PreviaBaixa(id: ContaAPagarId, dtBaixa: string) {
    const conta = await this.ContaParaBaixa(id);

    return this.CalcularBaixa(conta, dtBaixa);
  }

  /**
   * Registra a baixa de uma conta em aberto: grava `dtBaixa` e, conforme a data em relação
   * ao vencimento, a multa (atraso) ou o desconto (antecipação) calculados pelos percentuais
   * da condição de pagamento da compra do mesmo documento, além do `valorBaixa` (valor total
   * da conta). 404 se a conta não existe; 409 se ela está cancelada ou já foi baixada.
   */
  async BaixarConta(id: ContaAPagarId, dtBaixa: string, codUser: number) {
    const conta = await this.ContaParaBaixa(id);
    const baixa = await this.CalcularBaixa(conta, dtBaixa);

    const baixada = await this.repo.Baixar(
      id,
      { dtBaixa, multa: baixa.multa, desconto: baixa.desconto, valorBaixa: baixa.vlrTotal },
      codUser
    );

    if (!baixada) {
      throw new AppError('Esta conta a pagar já foi baixada.', 409);
    }

    return ComVlrTotal(baixada);
  }

  // Conta que ainda pode ser baixada: existe, está ativa e não tem baixa.
  private async ContaParaBaixa(id: ContaAPagarId): Promise<ContasAPagar> {
    const conta = await this.repo.FindById(id);

    if (!conta) {
      throw new AppError('Conta a pagar não encontrada.', 404);
    }

    if (!conta.isActive) {
      throw new AppError('A conta a pagar está cancelada e não pode ser baixada.', 409);
    }

    if (conta.dtBaixa) {
      throw new AppError('Esta conta a pagar já foi baixada.', 409);
    }

    return conta;
  }

  /**
   * Multa/desconto da baixa: os percentuais vêm da condição de pagamento da compra do mesmo
   * documento (número, modelo, série e fornecedor). Conta sem compra correspondente (conta
   * avulsa) mantém a multa e o desconto já gravados. O juro não muda — o do parcelamento já
   * foi gravado na geração da conta; multa e desconto incidem sobre a amortização (`valor`).
   */
  private async CalcularBaixa(conta: ContasAPagar, dtBaixa: string) {
    const compra = await this.comprasRepo.FindById({
      numero: conta.numero,
      modelo: conta.modelo,
      serie: conta.serie,
      codForn: conta.codFornecedor,
    });
    const condicao = compra ? await this.condicoesRepo.FindById(compra.codCondDePag) : null;

    const encargos = CalcularEncargosBaixa({
      valor: conta.valor,
      dtVencimento: conta.dtVencimento,
      dtBaixa,
      multaPercentual: condicao?.multaCondPag ?? '0.00',
      descontoPercentual: condicao?.descontoCondPag ?? '0.00',
    });

    const multa = condicao ? encargos.multa : conta.multa;
    const desconto = condicao ? encargos.desconto : conta.desconto;
    const situacao: SituacaoBaixa = encargos.situacao;

    return {
      multa,
      desconto,
      vlrTotal: CalcularVlrTotalConta({ valor: conta.valor, juro: conta.juro, multa, desconto }),
      diferenca: CalcularVlrTotalConta({ valor: '0.00', juro: '0.00', multa, desconto }),
      situacao,
    };
  }

  /**
   * Uma conta em aberto por parcela da compra. A parcela já traz o juro da condição (Tabela
   * Price); a conta o separa: `valor` = amortização e `juro` = juro daquela parcela, de modo
   * que o total da conta é a própria prestação. `vlrTotal` é o total à vista da compra.
   */
  async CreatePagamentosPorCompra(
    compraId: CompraId,
    vlrTotal: string,
    codUser: number,
    transaction?: postgres.TransactionSql
  ) {
    const compra = await this.comprasRepo.FindById(compraId, transaction);

    if (!compra) {
      throw new AppError('Compra não encontrada', 404);
    }

    const condicao = await this.condicoesRepo.FindById(compra.codCondDePag, transaction);
    const parcelas = [...(await this.comprasRepo.ListParcelas(compraId, transaction))].sort(
      (primeira, segunda) => primeira.numParcela - segunda.numParcela
    );

    const partes = DecomporParcelasPrice(
      vlrTotal,
      condicao?.juroCondPag ?? '0.00',
      parcelas.map((parcela) => parcela.valor)
    );

    for (const [indice, parcela] of parcelas.entries()) {
      await this.repo.Create(
        ParaContaInput(compraId, parcela, partes[indice]),
        codUser,
        transaction
      );
    }
  }

  /**
   * Exclusão (soft delete) das contas a pagar de uma compra. Não existe exclusão nem
   * cancelamento avulso pela tela de Contas a Pagar: a conta só cai junto com a compra que
   * a originou, por isso este método é chamado exclusivamente pelo `CancelarCompra`,
   * dentro da mesma transação (RNF06).
   *
   * A compra do mesmo documento (número, modelo, série e fornecedor) precisa já estar
   * desativada (`isActive = false`) — se ainda estiver ativa, nenhuma conta é tocada (409).
   * Todas as parcelas ainda não canceladas recebem a justificativa da compra; cada uma é
   * excluída pela sua chave primária completa (documento + fornecedor + parcela).
   */
  async CancelarContasDaCompra(
    compraId: CompraId,
    justificativaCancelamento: string,
    codUser: number,
    transaction?: postgres.TransactionSql
  ) {
    const compra = await this.comprasRepo.FindById(compraId, transaction);

    if (!compra) {
      throw new AppError('Compra não encontrada.', 404);
    }

    if (compra.isActive) {
      throw new AppError(
        'As contas a pagar só podem ser excluídas a partir de uma compra cancelada.',
        409
      );
    }

    const contas = await this.repo.ListAtivasPorDocumento(
      {
        numero: compraId.numero,
        modelo: compraId.modelo,
        serie: compraId.serie,
        codFornecedor: compraId.codForn,
      },
      transaction
    );

    const contaBaixada = contas.find((conta) => conta.dtBaixa != null);

    if (contaBaixada) {
      throw new AppError(
        'Não é possível cancelar a compra pois existem contas a pagar já baixadas.',
        409
      );
    }

    const canceladas = [];

    for (const conta of contas) {
      const id: ContaAPagarId = {
        numero: conta.numero,
        modelo: conta.modelo,
        serie: conta.serie,
        codFornecedor: conta.codFornecedor,
        parcela: conta.parcela,
      };

      const cancelada = await this.repo.Cancelar(
        id,
        justificativaCancelamento,
        codUser,
        transaction
      );

      if (!cancelada) {
        throw new AppError('Esta conta a pagar já foi cancelada.', 409);
      }

      canceladas.push(ComVlrTotal(cancelada));
    }

    return canceladas;
  }

  async ValidarChave(chave: ChaveContaAPagar) {
    await ValidarDocumentoFiscalInexistente(chave, (c) => this.repo.ExisteDocumento(c));

    return { valido: true };
  }
}
