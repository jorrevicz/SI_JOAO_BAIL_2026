import api from './api';

// Chave natural da conta: documento (número, modelo, série) + cliente + parcela.
export interface ContaAReceberId {
  numero: string;
  modelo: string;
  serie: string;
  codCliente: number;
  parcela: number;
}

export interface ContaAReceber {
  numero: string;
  modelo: string;
  serie: string;
  parcela: number;
  codCliente: number;
  codFormaDePag: number;
  dtVencimento: string | null;
  valor: string;
  juro: string;
  desconto: string;
  multa: string;
  valorBaixa: string | null;
  vlrTotal: string;
  dtBaixa: string | null;
  justificativaCancelamento: string | null;
  // OS de origem (faturamento da OS); nula na venda avulsa.
  numOdS: number | null;
  dtCriacao: string;
  dtEdicao: string;
  codUser: number | null;
  isActive: boolean;
}

// Linha da listagem (GET sem chave): descrições das FKs que o Backend acrescenta por
// LEFT JOIN (nome do cliente e descrição da forma de pagamento), exibidas ao lado dos códigos nas tabelas.
export interface ContaAReceberListagem extends ContaAReceber {
  cliente: string | null;
  formaDePag: string | null;
}

function montarPath(id: ContaAReceberId) {
  return `${id.numero}/${id.modelo}/${id.serie}/${id.codCliente}/${id.parcela}`;
}

export interface CalcularTotalContaInput {
  valor: string;
  juro: string;
  multa: string;
  desconto: string;
}

// Prévia da baixa calculada pelo Backend (nada é gravado).
export interface PreviaBaixa {
  multa: string;
  desconto: string;
  vlrTotal: string;
  diferenca: string;
  situacao: 'antecipada' | 'no vencimento' | 'atrasada';
}

export const contasReceberService = {
  // Prévia do valor total: a conta é feita pelo Backend, o Frontend só exibe o resultado.
  calcularTotal: (dados: CalcularTotalContaInput) =>
    api
      .post<{ vlrTotal: string }>('/api/contas-receber/calcular', dados)
      .then((resposta) => resposta.data),

  listar: (params?: { limit?: number }) =>
    api
      .get<ContaAReceberListagem[]>('/api/contas-receber', { params })
      .then((resposta) => resposta.data),

  obter: (id: ContaAReceberId) =>
    api
      .get<ContaAReceber>(`/api/contas-receber/${montarPath(id)}`)
      .then((resposta) => resposta.data),

  previaBaixa: (id: ContaAReceberId, dtBaixa: string) =>
    api
      .post<PreviaBaixa>(`/api/contas-receber/${montarPath(id)}/baixar/previa`, { dtBaixa })
      .then((resposta) => resposta.data),

  baixar: (id: ContaAReceberId, dtBaixa: string) =>
    api
      .patch<ContaAReceber>(`/api/contas-receber/${montarPath(id)}/baixar`, { dtBaixa })
      .then((resposta) => resposta.data),
};
