import {
  ComVlrTotal,
  CalcularVlrTotalConta,
  CalcularEncargosBaixa,
} from '../../shared/conta/contaTotal';
import type { ValoresConta } from '../../shared/conta/contaTotal';
import { AppError } from '../../shared/errors/AppError';
import { ContasReceberRepository } from './contasReceber.repository';
import type { ContaAReceberId } from './contasReceber.repository';
import { ValidarDocumentoFiscalInexistente } from '../../shared/documento-fiscal/documentoFiscal.service';
import type ContasAReceber from '../../db/types/public/ContasAReceber';
import type { ChaveContaAReceber } from './contasReceber.schema';

export class ContasReceberService {
  constructor(private readonly repo: ContasReceberRepository = new ContasReceberRepository()) {}

  async ListContas(limit = 50, afterCursor?: ContaAReceberId) {
    return (await this.repo.List(limit, afterCursor)).map(ComVlrTotal);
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
    const baixa = this.CalcularBaixa(await this.ContaParaBaixa(id), dtBaixa);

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

  // A origem (NFS-e da OS) ainda não existe: sem condição de pagamento para consultar, a multa
  // e o desconto gravados são mantidos. Os percentuais da condição entram na T-144.
  private CalcularBaixa(conta: ContasAReceber, dtBaixa: string) {
    const { situacao } = CalcularEncargosBaixa({
      valor: conta.valor,
      dtVencimento: conta.dtVencimento,
      dtBaixa,
      multaPercentual: '0.00',
      descontoPercentual: '0.00',
    });
    const { multa, desconto } = conta;

    return {
      multa,
      desconto,
      vlrTotal: CalcularVlrTotalConta(conta),
      diferenca: CalcularVlrTotalConta({ valor: '0.00', juro: '0.00', multa, desconto }),
      situacao,
    };
  }
}
