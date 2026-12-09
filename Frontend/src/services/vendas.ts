import api from './api';
import type { ParcelaCompra, ParcelaCompraInput, ParcelasGeradas } from './compras';

// Chave natural da venda: documento (número, modelo, série) + cliente.
export interface VendaId {
  numero: string;
  modelo: string;
  serie: string;
  codCliente: number;
}

// Uma venda tem só produtos (NF-e de saída) ou só serviços (NFS-e — faturamento da OS).
export type TipoVenda = 'produtos' | 'servicos';

export interface Venda extends VendaId {
  cliente: string;
  tipo: TipoVenda;
  // OS de origem, quando a venda veio do faturamento de uma ordem de serviço.
  numOdS: number | null;
  codTransp: number | null;
  transportadora: string | null;
  codCondDePag: number;
  condicaoPagamento: string | null;
  dtEmissao: string;
  dtSaida: string | null;
  frete: string;
  seguro: string;
  despesas: string;
  vlrTotal: string;
  justificativaCancelamento: string | null;
  isActive: boolean;
}

export interface VendaDetalhe extends Venda {
  totalProdutos: string;
  totalDescontos: string;
  itens: {
    codProduto: number;
    produto: string;
    unidade: string;
    quantidade: number;
    valorUnitario: string;
    desconto: string;
    valorLiquido: string;
  }[];
  servicos: {
    codServico: number;
    servico: string;
    quantidade: number;
    valorUnitario: string;
    valorTotal: string;
  }[];
  parcelas: ParcelaCompra[];
  notaFiscal: { fretePorConta: string; infoCompl: string | null; isActive: boolean } | null;
  notaServico: { dtEmissao: string; infoCompl: string | null; isActive: boolean } | null;
}

// Preço e unidade não são enviados: vêm do cadastro do produto.
export interface ItemVendaInput {
  codProduto: number;
  quantidade: number;
  desconto: string;
}

export interface CalculoVendaInput {
  frete: string;
  seguro: string;
  despesas: string;
  itens: ItemVendaInput[];
}

export interface CalculoVenda {
  totalProdutos: string;
  totalDescontos: string;
  totalQuantidade: number;
  vlrTotal: string;
  itens: (ItemVendaInput & {
    produto: string;
    valorUnitario: string;
    valorLiquido: string;
    estoqueAtual: number | null;
    estoqueResultante: number;
  })[];
}

export interface CreateVendaInput extends CalculoVendaInput {
  numero: string;
  modelo: string;
  serie: string;
  codCliente: number;
  codTransp: number | null;
  codCondDePag: number;
  dtEmissao: string;
  dtSaida: string | null;
  parcelas: ParcelaCompraInput[];
  fretePorConta: string;
  infoCompl: string | null;
}

const caminho = (id: VendaId) =>
  `/api/vendas/${id.numero}/${id.modelo}/${id.serie}/${id.codCliente}`;

export const vendasService = {
  listar: () =>
    api.get<Venda[]>('/api/vendas', { params: { limit: 100 } }).then((resposta) => resposta.data),

  obter: (id: VendaId) => api.get<VendaDetalhe>(caminho(id)).then((resposta) => resposta.data),

  validarChave: (chave: VendaId) =>
    api
      .get<{ valido: boolean }>('/api/vendas/validar', { params: chave })
      .then((resposta) => resposta.data),

  calcular: (dados: CalculoVendaInput) =>
    api.post<CalculoVenda>('/api/vendas/calculo', dados).then((resposta) => resposta.data),

  gerarParcelas: (dados: CalculoVendaInput & { codCondDePag: number; dtEmissao: string }) =>
    api.post<ParcelasGeradas>('/api/vendas/parcelas', dados).then((resposta) => resposta.data),

  criar: (dados: CreateVendaInput) =>
    api.post<VendaDetalhe>('/api/vendas', dados).then((resposta) => resposta.data),

  cancelar: (id: VendaId, dados: { justificativaCancelamento: string }) =>
    api.patch<VendaDetalhe>(`${caminho(id)}/cancelar`, dados).then((resposta) => resposta.data),
};
