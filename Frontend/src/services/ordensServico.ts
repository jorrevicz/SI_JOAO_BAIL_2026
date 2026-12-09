import api from './api';
import type { ParcelaCompraInput, ParcelasGeradas } from './compras';
import type { VendaId } from './vendas';

export interface Aparelho {
  codAparelho: number;
  aparelho: string | null;
  serie: string | null;
  modelo: string | null;
  voltagem: string;
  garantia: string | null;
}

export interface Equipamento {
  codEquipamento: number;
  equipamento: string;
  grupoUser: string | null;
  soEq: string;
  socketEq: string;
  memoriaRam: string;
  tipoOffice: string;
  placaMae: string;
  bios: string;
  capacidadeRam: string;
  possuiSSD: boolean;
  possuiHD: boolean;
  capacidadeArmz: string;
  usoArmz: string;
}

export interface ProcedimentoOdS {
  numOdS: number;
  codProcedimento: number;
  ordem: number;
  posicao: string | null;
  checagem: boolean | null;
  obsProcedimento: string | null;
  dthFim: string | null;
}

export interface ServicoOdS {
  numOdS: number;
  codServico: number;
  qtdServico: number;
  // Responsável pelo serviço nesta execução (e o nome dele, via JOIN no Backend).
  codFuncionario: number;
  funcionario: string | null;
  // Preço do serviço no momento do lançamento (não acompanha o catálogo).
  vlrUnitario: string;
}

export interface OrcamentoPecaOdS {
  numOdS: number;
  codPeca: number;
  vlrPv: string;
  aprovado: boolean;
}

export interface SubstituirPecaOdS {
  numOdS: number;
  codPeca: number;
  qtdPeca: number;
  vlrUnitarioPeca: string;
}

export interface OrdemServico {
  numOdS: number;
  codCliente: number;
  atendente: string;
  dtAtendimento: string | null;
  dtExecucao: string | null;
  codAparelho: number;
  acessorio: string | null;
  defeito: string;
  obsBalcao: string | null;
  obsTecnica: string | null;
  entreguePara: string | null;
  tipoOdS: string;
  codEquipamento: number | null;
  historicoManutencao: string | null;
  solicitante: string | null;
  situacao: string;
  justificativaCancelamento: string | null;
  dtCriacao: string;
  dtEdicao: string;
  codUser: number | null;
  isActive: boolean;
}

// Linha da listagem (GET sem chave): descrições das FKs que o Backend acrescenta por
// LEFT JOIN (nome do cliente e nome do aparelho ("aparelho" é o objeto no detalhe)), exibidas ao lado dos códigos nas tabelas.
export interface OrdemServicoListagem extends OrdemServico {
  cliente: string | null;
  nomeAparelho: string | null;
  // Vendas ativas do faturamento (NF-e das peças e NFS-e dos serviços) e parcelas a receber
  // ainda sem baixa — a entrega só é liberada com todas recebidas.
  vendaPecas: VendaId | null;
  vendaServicos: VendaId | null;
  parcelasEmAberto: number;
}

export interface OrdemServicoDetalhe extends OrdemServico {
  aparelho: Aparelho;
  equipamento: Equipamento | null;
  procedimentos: ProcedimentoOdS[];
  servicos: ServicoOdS[];
  orcamentoPecas: OrcamentoPecaOdS[];
  substituicaoPecas: SubstituirPecaOdS[];
}

export interface AparelhoInput {
  aparelho?: string | null;
  serie?: string | null;
  // Opcionais: em branco, o Backend grava nulo.
  modelo: string;
  voltagem: string;
  garantia: string;
}

export interface EquipamentoInput {
  equipamento: string;
  grupoUser?: string | null;
  soEq: string;
  socketEq: string;
  memoriaRam: string;
  tipoOffice: string;
  placaMae: string;
  bios: string;
  capacidadeRam: string;
  possuiSSD: boolean;
  possuiHD: boolean;
  capacidadeArmz: string;
  usoArmz: string;
}

export interface AbrirOrdemServicoInput {
  codCliente: number;
  atendente: string;
  acessorio?: string | null;
  defeito: string;
  obsBalcao?: string | null;
  tipoOdS: string;
  solicitante?: string | null;
  aparelho: AparelhoInput;
}

export interface ProcedimentoOdSInput {
  codProcedimento: number;
  posicao?: string | null;
  checagem: boolean;
  dthFim: string;
  obsProcedimento?: string | null;
}

export interface OrcamentoPecaOdSInput {
  codPeca: number;
  vlrPv: string;
  // Aprovação do cliente, marcada por checkbox na tabela do orçamento do diagnóstico.
  aprovado: boolean;
}

export interface RegistrarDiagnosticoInput {
  historicoManutencao?: string | null;
  procedimentos: ProcedimentoOdSInput[];
  orcamentoPecas: OrcamentoPecaOdSInput[];
  equipamento?: EquipamentoInput | null;
}

export interface ServicoOdSInput {
  codServico: number;
  qtdServico: number;
  codFuncionario: number;
}

export interface RegistrarExecucaoInput {
  servicos: ServicoOdSInput[];
  obsTecnica?: string | null;
}

export interface SubstituirPecaOdSInput {
  codPeca: number;
  qtdPeca: number;
  vlrUnitarioPeca: number;
}

export interface RegistrarSubstituicaoPecasInput {
  pecas: SubstituirPecaOdSInput[];
}

// Faturamento da OS (Lote OS-C): uma venda das peças (NF-e) e uma dos serviços (NFS-e).
export type TipoFaturamento = 'pecas' | 'servicos';

export interface GrupoFaturamento<TItem> {
  itens: TItem[];
  total: string;
  // Venda ativa que já faturou o grupo, ou null.
  venda: { numero: string; modelo: string; serie: string; codCliente: number } | null;
}

export interface PreviaFaturamento {
  numOdS: number;
  situacao: string;
  codCliente: number;
  cliente: string | null;
  codCondDePag: number | null;
  pecas: GrupoFaturamento<{
    codProduto: number;
    produto: string;
    quantidade: number;
    valorUnitario: string;
  }>;
  servicos: GrupoFaturamento<{
    codServico: number;
    servico: string;
    quantidade: number;
    valorUnitario: string;
  }>;
}

export interface FaturarOSInput {
  tipo: TipoFaturamento;
  numero: string;
  modelo: string;
  serie: string;
  codCondDePag: number;
  dtEmissao: string;
  codTransp: number | null;
  dtSaida: string | null;
  fretePorConta: string | null;
  infoCompl: string | null;
  parcelas: ParcelaCompraInput[];
}

export const ordensServicoService = {
  listar: (params?: { limit?: number; after?: number; codCliente?: number }) =>
    api
      .get<OrdemServicoListagem[]>('/api/ordens-servico', { params })
      .then((resposta) => resposta.data),

  obter: (numOdS: number) =>
    api.get<OrdemServicoDetalhe>(`/api/ordens-servico/${numOdS}`).then((resposta) => resposta.data),

  abrir: (dados: AbrirOrdemServicoInput) =>
    api.post<OrdemServicoDetalhe>('/api/ordens-servico', dados).then((resposta) => resposta.data),

  remover: (numOdS: number) => api.delete(`/api/ordens-servico/${numOdS}`),

  registrarDiagnostico: (numOdS: number, dados: RegistrarDiagnosticoInput) =>
    api
      .patch<OrdemServicoDetalhe>(`/api/ordens-servico/${numOdS}/diagnostico`, dados)
      .then((resposta) => resposta.data),

  registrarExecucao: (numOdS: number, dados: RegistrarExecucaoInput) =>
    api
      .patch<OrdemServicoDetalhe>(`/api/ordens-servico/${numOdS}/execucao`, dados)
      .then((resposta) => resposta.data),

  registrarSubstituicaoPecas: (numOdS: number, dados: RegistrarSubstituicaoPecasInput) =>
    api
      .patch<OrdemServicoDetalhe>(`/api/ordens-servico/${numOdS}/substituicao-pecas`, dados)
      .then((resposta) => resposta.data),

  previaFaturamento: (numOdS: number) =>
    api
      .get<PreviaFaturamento>(`/api/ordens-servico/${numOdS}/faturamento`)
      .then((resposta) => resposta.data),

  gerarParcelasFaturamento: (
    numOdS: number,
    dados: { tipo: TipoFaturamento; codCondDePag: number; dtEmissao: string }
  ) =>
    api
      .post<ParcelasGeradas>(`/api/ordens-servico/${numOdS}/faturamento/parcelas`, dados)
      .then((resposta) => resposta.data),

  faturar: (numOdS: number, dados: FaturarOSInput) =>
    api
      .post<PreviaFaturamento>(`/api/ordens-servico/${numOdS}/faturamento`, dados)
      .then((resposta) => resposta.data),

  entregar: (numOdS: number, dados: { entreguePara: string }) =>
    api
      .patch<OrdemServico>(`/api/ordens-servico/${numOdS}/entrega`, dados)
      .then((resposta) => resposta.data),

  cancelar: (numOdS: number, dados: { justificativaCancelamento: string }) =>
    api.patch(`/api/ordens-servico/${numOdS}/cancelar`, dados),
};
