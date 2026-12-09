import api from './api';
import type { ParcelaCompra } from './compras';

// Opções do leiaute da NF-e (iguais às aceitas pelo Backend), informadas no formulário da compra.
export const FRETE_POR_CONTA = [
  'Emitente',
  'Destinatário',
  'Terceiros',
  'Próprio remetente',
  'Próprio destinatário',
  'Sem frete',
] as const;

// Chave da NF-e: as mesmas chaves da compra de origem (documento + fornecedor).
export interface NotaFiscalId {
  numero: string;
  modelo: string;
  serie: string;
  codFornecedor: number;
}

// Linha da listagem (GET /api/notas-fiscais). A nota nasce com o lançamento da compra e
// suas datas são as de emissão e chegada dela. O total é calculado pelo Backend.
export interface NotaFiscal extends NotaFiscalId {
  fornecedor: string;
  dhEmiNfe: string;
  dhSaiNfe: string | null;
  fretePorConta: string;
  infoCompl: string | null;
  frete: string;
  seguro: string;
  despesas: string;
  vlrTotalNota: string;
  justificativaCancelamento: string | null;
  dtCriacao: string;
  dtEdicao: string;
  codUser: number | null;
  isActive: boolean;
}

// Item da nota: quantidade, valor e desconto copiados da compra; sem tributação.
export interface ItemNotaFiscal {
  codProduto: number;
  produto: string;
  undProduto: string;
  quantidade: number;
  valorUnitario: string;
  desconto: string;
  valorProduto: string;
}

// Detalhe (GET /api/notas-fiscais/:numero/:modelo/:serie/:codFornecedor) — é também a
// consulta da compra lançada: emitente, transporte, condição e parcelas vêm da compra.
export interface NotaFiscalDetalhe extends NotaFiscal {
  cpfCnpjForn: string;
  inscEstSubTrib: string | null;
  codTransp: number | null;
  transportadora: string | null;
  codCondDePag: number;
  condicaoPagamento: string;
  dtEmissaoCompra: string;
  dtChegada: string;
  totalProdutos: string;
  totalDescontos: string;
  itens: ItemNotaFiscal[];
  parcelas: ParcelaCompra[];
}

const caminho = (id: NotaFiscalId) =>
  `/api/notas-fiscais/${id.numero}/${id.modelo}/${id.serie}/${id.codFornecedor}`;

// Linha da listagem de NFS-e (GET /api/notas-fiscais/servicos); a consulta é a da venda.
export interface NotaFiscalServico {
  numero: string;
  modelo: string;
  serie: string;
  codCliente: number;
  cliente: string;
  numOdS: number | null;
  dtEmissao: string;
  infoCompl: string | null;
  vlrTotalNota: string;
  justificativaCancelamento: string | null;
  dtCriacao: string;
  dtEdicao: string;
  codUser: number | null;
  isActive: boolean;
}

// Linha da listagem de NF-e de saída (GET /api/notas-fiscais/saidas); a consulta é a da venda.
export interface NotaFiscalSaida {
  numero: string;
  modelo: string;
  serie: string;
  codCliente: number;
  cliente: string;
  dhEmiNfe: string;
  dhSaiNfe: string | null;
  fretePorConta: string;
  vlrTotalNota: string;
  justificativaCancelamento: string | null;
  isActive: boolean;
}

// Só consultas: a nota é gerada com o lançamento da compra e cancelada junto com ela
// (`comprasService.criar` / `comprasService.cancelar`).
export const notasFiscaisService = {
  listar: (params?: { codFornecedor?: number; limit?: number }) =>
    api
      .get<NotaFiscal[]>('/api/notas-fiscais', { params: { limit: 100, ...params } })
      .then((resposta) => resposta.data),

  listarSaidas: () =>
    api
      .get<NotaFiscalSaida[]>('/api/notas-fiscais/saidas', { params: { limit: 100 } })
      .then((resposta) => resposta.data),

  listarServicos: () =>
    api
      .get<NotaFiscalServico[]>('/api/notas-fiscais/servicos', { params: { limit: 100 } })
      .then((resposta) => resposta.data),

  obter: (id: NotaFiscalId) =>
    api.get<NotaFiscalDetalhe>(caminho(id)).then((resposta) => resposta.data),
};
