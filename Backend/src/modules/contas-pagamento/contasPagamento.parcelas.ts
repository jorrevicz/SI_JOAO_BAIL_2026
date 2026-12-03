import { CompraParcela, type CompraId } from '../compras/compras.repository';
import { CreateContasAPAgarInput } from './contasPagamento.schema';
import type { ParcelaDecomposta } from '../compras/compras.calculo';

export function ParaContaInput(
  compraId: CompraId,
  parcela: CompraParcela,
  { amortizacao, juro }: ParcelaDecomposta
): CreateContasAPAgarInput {
  return {
    modelo: compraId.modelo,
    numero: compraId.numero,
    serie: compraId.serie,
    parcela: parcela.numParcela,
    codFornecedor: compraId.codForn,
    codFormaDePag: parcela.codFormaDePag,
    dtVencimento: parcela.dtVencimento,
    // A prestação da compra se divide em amortização (valor) e juro do parcelamento.
    valor: amortizacao,
    juro,
    desconto: '0.00',
    multa: '0.00',
    isActive: true,
  };
}
