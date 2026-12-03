import api from './api';

// Chave natural da conta: documento (número, modelo, série) + fornecedor + parcela.
export interface ContaAPagarId
{
  numero:        string;
  modelo:        string;
  serie:         string;
  codFornecedor: number;
  parcela:       number;
}

export interface ContaAPagar
{
  numero:                     string;
  modelo:                     string;
  serie:                      string;
  parcela:                    number;
  codFornecedor:               number;
  codFormaDePag:               number;
  dtVencimento:                string | null;
  valor:                       string;
  juro:                        string;
  desconto:                    string;
  multa:                       string;
  valorBaixa:                  string | null;
  vlrTotal:                    string;
  dtBaixa:                     string | null;
  justificativaCancelamento:   string | null;
  dtCriacao:                   string;
  dtEdicao:                    string;
  codUser:                     number | null;
  isActive:                    boolean;
}

// Linha da listagem (GET sem chave): descrições das FKs que o Backend acrescenta por
// LEFT JOIN (nome do fornecedor e descrição da forma de pagamento), exibidas ao lado dos códigos nas tabelas.
export interface ContaAPagarListagem extends ContaAPagar
{
  fornecedor: string | null;
  formaDePag: string | null;
}

export interface CreateContaAPagarInput
{
  numero:        string;
  modelo:        string;
  serie:         string;
  parcela:       number;
  codFornecedor: number;
  codFormaDePag: number;
  dtVencimento:  string;
  valor:         string;
  juro:          string;
  desconto:      string;
  multa:         string;
  // A conta pode nascer em aberto: a data da baixa é opcional e registrada depois por
  // `baixar`. O valor da baixa não é enviado — o Backend grava o valor total da conta. O
  // cancelamento só acontece pela compra do mesmo documento (PATCH /api/compras/.../cancelar).
  dtBaixa?:      string;
  isActive:      boolean;
}

function montarPath ( id: ContaAPagarId )
{
  return `${ id.numero }/${ id.modelo }/${ id.serie }/${ id.codFornecedor }/${ id.parcela }`;
}

export interface CalcularTotalContaInput
{
  valor:    string;
  juro:     string;
  multa:    string;
  desconto: string;
}

// Prévia da baixa calculada pelo Backend (nada é gravado): multa (atraso) ou desconto
// (antecipação) pelos percentuais da condição de pagamento da compra, valor total da baixa e
// diferença sobre o valor da parcela (positiva = multa, negativa = desconto).
export type SituacaoBaixa = 'antecipada' | 'no vencimento' | 'atrasada';

export interface PreviaBaixa
{
  multa:     string;
  desconto:  string;
  vlrTotal:  string;
  diferenca: string;
  situacao:  SituacaoBaixa;
}

export const contasPagamentoService = {
  // Prévia do valor total: a conta é feita pelo Backend, o Frontend só exibe o resultado.
  calcularTotal: (
    dados: CalcularTotalContaInput
  ) => api
    .post < { vlrTotal: string } > ( '/api/contas-pagamento/calcular', dados )
    .then ( ( resposta ) => resposta.data ),

  listar: (
    params?: { limit?: number }
  ) => api
    .get < ContaAPagarListagem[] > ( '/api/contas-pagamento', { params } )
    .then ( ( resposta ) => resposta.data ),

  obter: (
    id: ContaAPagarId
  ) => api
    .get < ContaAPagar > ( `/api/contas-pagamento/${ montarPath ( id ) }` )
    .then ( ( resposta ) => resposta.data ),

  criar: (
    dados: CreateContaAPagarInput
  ) => api
    .post < ContaAPagar > ( '/api/contas-pagamento', dados )
    .then ( ( resposta ) => resposta.data ),

  // Prévia da baixa para a data informada (POST .../baixar/previa).
  previaBaixa: (
    id: ContaAPagarId,
    dtBaixa: string
  ) => api
    .post < PreviaBaixa > ( `/api/contas-pagamento/${ montarPath ( id ) }/baixar/previa`, { dtBaixa } )
    .then ( ( resposta ) => resposta.data ),

  // Registra a baixa de uma conta em aberto (PATCH .../baixar): o Backend grava a data e
  // calcula multa/desconto e o valor da baixa.
  baixar: (
    id: ContaAPagarId,
    dtBaixa: string
  ) => api
    .patch < ContaAPagar > ( `/api/contas-pagamento/${ montarPath ( id ) }/baixar`, { dtBaixa } )
    .then ( ( resposta ) => resposta.data ),

  validarChave: (
    chave: ContaAPagarId
  ) => api
    .get < { valido: true } > ( '/api/contas-pagamento/validar', { params: chave } )
    .then ( ( resposta ) => resposta.data )
};
