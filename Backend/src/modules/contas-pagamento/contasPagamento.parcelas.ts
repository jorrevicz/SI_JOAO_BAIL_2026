import { CompraParcela, type CompraId } from "../compras/compras.repository";
import { CreateContasAPAgarInput } from "./contasPagamento.schema";

export function ParaContaInput(compraId: CompraId, parcela: CompraParcela): CreateContasAPAgarInput {
  return {
    modelo: compraId.modelo,
    numero: compraId.numero,
    serie: compraId.serie,
    parcela: parcela.numParcela,
    codFornecedor: compraId.codForn,
    codFormaDePag: parcela.codFormaDePag,
    dtVencimento: parcela.dtVencimento,
    valor: parcela.valor,
    juro: '0.00',
    desconto: '0.00',
    multa: '0.00',
    isActive: true
  }
}
