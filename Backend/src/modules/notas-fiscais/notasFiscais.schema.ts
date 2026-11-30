import { z } from 'zod';

// A NF-e de entrada é gerada com o lançamento da compra (`POST /api/compras`): os únicos
// campos dela informados pelo usuário — frete por conta e informações complementares — vêm
// no formulário da compra e são validados por `camposNotaDaCompra` (ver `compras.schema.ts`).
// Não há chave de acesso nem tributação (CFOP, CSOSN, alíquotas) a informar.

// Modalidade do frete da NF-e (campo `modFrete` do leiaute).
export const FRETE_POR_CONTA = [
    'Emitente',
    'Destinatário',
    'Terceiros',
    'Próprio remetente',
    'Próprio destinatário',
    'Sem frete',
] as const;

export type FretePorConta = typeof FRETE_POR_CONTA[ number ];

export const camposNotaDaCompra = {
    fretePorConta: z
        .enum ( FRETE_POR_CONTA, { message: `O frete por conta deve ser um destes: ${ FRETE_POR_CONTA.join ( ', ' ) }.` } ),
    infoCompl: z
        .string()
        .trim()
        .max ( 2000, 'As informações complementares devem ter no máximo 2000 caracteres.' )
        .nullish(),
};

export interface DadosNotaDaCompra
{
    fretePorConta: FretePorConta;
    infoCompl?:    string | null;
}
