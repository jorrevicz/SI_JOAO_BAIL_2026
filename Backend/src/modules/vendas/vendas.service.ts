import { AppError } from '../../shared/errors/AppError';
import { ValidarDocumentoFiscalInexistente } from '../../shared/documento-fiscal/documentoFiscal.service';
import { CalcularCompra } from '../compras/compras.calculo';
import type { CompraEntrada } from '../compras/compras.calculo';
import { VendasRepository } from './vendas.repository';
import type { VendaId, FiltrosVenda } from './vendas.repository';

export class VendasService {
  constructor(private readonly repo: VendasRepository = new VendasRepository()) {}

  async ListVendas(limit = 50, afterCursor?: VendaId, filtros: FiltrosVenda = {}) {
    const vendas = await this.repo.List(limit, afterCursor, filtros);

    return Promise.all(
      vendas.map(async (venda) => ({
        ...venda,
        vlrTotal: this.CalcularTotal(venda, await this.repo.ListItens(venda)),
      }))
    );
  }

  async FindVenda(id: VendaId) {
    const venda = await this.repo.FindById(id);

    if (!venda) {
      throw new AppError('Venda não encontrada.', 404);
    }

    const itens = await this.repo.ListItens(id);

    return {
      ...venda,
      vlrTotal: this.CalcularTotal(venda, itens),
      itens,
      parcelas: await this.repo.ListParcelas(id),
    };
  }

  async ValidarChave(chave: VendaId) {
    await ValidarDocumentoFiscalInexistente(chave, (chaveConsultada) =>
      this.repo.ExisteDocumento(chaveConsultada)
    );

    return { valido: true };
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
