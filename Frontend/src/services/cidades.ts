import api from './api';

export interface Cidade
{
  codCidade: number;
  codEstado: number;
  cidade: string;
  ddd: string | null;
  dtCriacao: string;
  dtEdicao: string;
  codUser: number | null;
  isActive: boolean;
}

// Linha da listagem (GET sem chave): descrições das FKs que o Backend acrescenta por
// LEFT JOIN (nome do estado), exibidas ao lado dos códigos nas tabelas.
export interface CidadeListagem extends Cidade
{
  estado: string | null;
}

export interface CreateCidadeInput
{
  codEstado: number;
  cidade: string;
  ddd: string;
  isActive: boolean;
}

export type UpdateCidadeInput = CreateCidadeInput;

export const cidadesService = {
  listar: (
    codEstado?: number,
    params?: { limit?: number; after?: number }
  ) => api
    .get < CidadeListagem[] > ( '/api/cidades', { params: { ...( codEstado ? { codEstado } : {} ), ...params } } )
    .then ( ( resposta ) => resposta.data ),

  obter: (
    id: number
  ) => api
    .get < Cidade > ( `/api/cidades/${ id }` )
    .then ( ( resposta ) => resposta.data ),

  criar: (
    dados: CreateCidadeInput
  ) => api
    .post < Cidade > ( '/api/cidades', dados )
    .then ( ( resposta ) => resposta.data ),

  atualizar: (
    id: number,
    dados: UpdateCidadeInput
  ) => api
    .put < Cidade > ( `/api/cidades/${ id }`, dados )
    .then ( ( resposta ) => resposta.data ),

  remover: (
    id: number
  ) => api
    .delete ( `/api/cidades/${ id }` ),
};
