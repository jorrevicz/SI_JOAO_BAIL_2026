import {
  ComVlrTotal,
  CalcularVlrTotalConta,
  CalcularEncargosBaixa,
} from '../../shared/conta/contaTotal';
import type { ValoresConta } from '../../shared/conta/contaTotal';
import { AppError } from '../../shared/errors/AppError';
import { ContasReceberRepository } from './contasReceber.repository';
import { VendasRepository } from '../vendas/vendas.repository';
import type { VendaId } from '../vendas/vendas.repository';
import { CondicoesPagamentoRepository } from '../condicoes-pagamento/condicoesPagamento.repository';
import { DecomporParcelasPrice } from '../compras/compras.calculo';
import type postgres from 'postgres';
import type { ContaAReceberId } from './contasReceber.repository';
import { ValidarDocumentoFiscalInexistente } from '../../shared/documento-fiscal/documentoFiscal.service';
import type ContasAReceber from '../../db/types/public/ContasAReceber';
import type { ChaveContaAReceber } from './contasReceber.schema';

export class ContasReceberService {
  constructor(
    private readonly repo: ContasReceberRepository = new ContasReceberRepository(),
    private readonly vendasRepo: VendasRepository = new VendasRepository(),
    private readonly condicoesRepo: CondicoesPagamentoRepository = new CondicoesPagamentoRepository()
  ) {}

  async ListContas(limit = 50, afterCursor?: ContaAReceberId, numOdS?: number) {
    return (await this.repo.List(limit, afterCursor, numOdS)).map(ComVlrTotal);
  }

  async FindConta(id: ContaAReceberId) {
    const conta = await this.repo.FindById(id);

    if (!conta) {
      throw new AppError('Conta a receber não encontrada.', 404);
    }

    return ComVlrTotal(conta);
  }

  // Prévia para o formulário: nada é gravado e o Frontend não faz a conta.
  CalcularTotal(valores: ValoresConta) {
    return { vlrTotal: CalcularVlrTotalConta(valores) };
  }

  /** Prévia da baixa (nada é gravado). 404 se não existe; 409 se cancelada ou já baixada. */
  async PreviaBaixa(id: ContaAReceberId, dtBaixa: string) {
    return this.CalcularBaixa(await this.ContaParaBaixa(id), dtBaixa);
  }

  /** Registra a baixa de uma conta em aberto; `valorBaixa` é o valor total da conta. */
  async BaixarConta(id: ContaAReceberId, dtBaixa: string, codUser: number) {
    const baixa = await this.CalcularBaixa(await this.ContaParaBaixa(id), dtBaixa);

    const baixada = await this.repo.Baixar(
      id,
      { dtBaixa, multa: baixa.multa, desconto: baixa.desconto, valorBaixa: baixa.vlrTotal },
      codUser
    );

    if (!baixada) {
      throw new AppError('Esta conta a receber já foi baixada.', 409);
    }

    return ComVlrTotal(baixada);
  }

  async ValidarChave(chave: ChaveContaAReceber) {
    await ValidarDocumentoFiscalInexistente(chave, (c) => this.repo.ExisteDocumento(c));

    return { valido: true };
  }

  /**
   * Uma conta em aberto por parcela da venda, na transação do lançamento, com a OS de origem
   * quando a venda vem do faturamento de uma OS. Como em Contas a
   * Pagar, a prestação se divide em amortização (`valor`) e juro; `vlrTotal` é o total à vista.
   */
  async CreateRecebimentosPorVenda(
    vendaId: VendaId,
    vlrTotal: string,
    codUser: number,
    transaction?: postgres.TransactionSql
  ) {
    const venda = await this.vendasRepo.FindById(vendaId, transaction);

    if (!venda) {
      throw new AppError('Venda não encontrada.', 404);
    }

    const condicao = await this.condicoesRepo.FindById(venda.codCondDePag, transaction);
    const parcelas = await this.vendasRepo.ListParcelas(vendaId, transaction);
    const partes = DecomporParcelasPrice(
      vlrTotal,
      condicao?.juroCondPag ?? '0.00',
      parcelas.map((parcela) => parcela.valor)
    );

    for (const [indice, parcela] of parcelas.entries()) {
      await this.repo.Create(
        {
          ...vendaId,
          parcela: parcela.numParcela,
          codFormaDePag: parcela.codFormaDePag,
          dtVencimento: parcela.dtVencimento,
          valor: partes[indice].amortizacao,
          juro: partes[indice].juro,
          desconto: '0.00',
          multa: '0.00',
          numOdS: venda.numOdS ?? null,
        },
        codUser,
        transaction
      );
    }
  }

  /**
   * Cancela as contas da venda, só chamado pelo cancelamento dela (mesma transação). A venda
   * precisa já estar desativada; com qualquer parcela recebida nada é cancelado (409).
   */
  async CancelarContasDaVenda(
    vendaId: VendaId,
    justificativaCancelamento: string,
    codUser: number,
    transaction?: postgres.TransactionSql
  ) {
    const venda = await this.vendasRepo.FindById(vendaId, transaction);

    if (!venda) {
      throw new AppError('Venda não encontrada.', 404);
    }

    if (venda.isActive) {
      throw new AppError(
        'As contas a receber só podem ser canceladas a partir de uma venda cancelada.',
        409
      );
    }

    const contas = await this.repo.ListAtivasPorDocumento(vendaId, transaction);

    if (contas.some((conta) => conta.dtBaixa != null)) {
      throw new AppError(
        'Não é possível cancelar a venda pois existem contas a receber já baixadas.',
        409
      );
    }

    for (const { numero, modelo, serie, codCliente, parcela } of contas) {
      await this.repo.Cancelar(
        { numero, modelo, serie, codCliente, parcela },
        justificativaCancelamento,
        codUser,
        transaction
      );
    }
  }

  // Conta que ainda pode ser baixada: existe, está ativa e não tem baixa.
  private async ContaParaBaixa(id: ContaAReceberId): Promise<ContasAReceber> {
    const conta = await this.repo.FindById(id);

    if (!conta) {
      throw new AppError('Conta a receber não encontrada.', 404);
    }

    if (!conta.isActive) {
      throw new AppError('A conta a receber está cancelada e não pode ser baixada.', 409);
    }

    if (conta.dtBaixa) {
      throw new AppError('Esta conta a receber já foi baixada.', 409);
    }

    return conta;
  }

  // Multa e desconto saem da condição de pagamento da venda do mesmo documento. Conta sem
  // venda correspondente mantém os valores gravados. O juro não muda.
  private async CalcularBaixa(conta: ContasAReceber, dtBaixa: string) {
    const venda = await this.vendasRepo.FindById({
      numero: conta.numero,
      modelo: conta.modelo,
      serie: conta.serie,
      codCliente: conta.codCliente,
    });
    const condicao = venda ? await this.condicoesRepo.FindById(venda.codCondDePag) : null;

    const encargos = CalcularEncargosBaixa({
      valor: conta.valor,
      dtVencimento: conta.dtVencimento,
      dtBaixa,
      multaPercentual: condicao?.multaCondPag ?? '0.00',
      descontoPercentual: condicao?.descontoCondPag ?? '0.00',
    });
    const multa = condicao ? encargos.multa : conta.multa;
    const desconto = condicao ? encargos.desconto : conta.desconto;

    return {
      multa,
      desconto,
      vlrTotal: CalcularVlrTotalConta({ valor: conta.valor, juro: conta.juro, multa, desconto }),
      diferenca: CalcularVlrTotalConta({ valor: '0.00', juro: '0.00', multa, desconto }),
      situacao: encargos.situacao,
    };
  }
}
