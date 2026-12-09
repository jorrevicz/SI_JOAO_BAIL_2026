import { z } from 'zod';
import {
  documentoFiscalSchema,
  CampoDataDia,
  HojeLocalDia,
} from '../../shared/documento-fiscal/documentoFiscal.schema';
import { parcelaCompraSchema, ValidarParcelas } from '../compras/compras.schema';
import { FRETE_POR_CONTA } from '../notas-fiscais/notasFiscais.schema';

// O faturamento da OS gera uma venda por grupo: as peças substituídas (NF-e de saída) e os
// serviços executados (NFS-e). Itens e valores vêm da OS; aqui só o documento e o pagamento.
export const TIPOS_FATURAMENTO = ['pecas', 'servicos'] as const;

export type TipoFaturamento = (typeof TIPOS_FATURAMENTO)[number];

const campoTipo = z.enum(TIPOS_FATURAMENTO, {
  message: 'Informe o que será faturado: peças ou serviços.',
});

const camposCondicao = {
  codCondDePag: z.coerce
    .number({ message: 'A condição de pagamento é obrigatória.' })
    .int()
    .positive('A condição de pagamento é obrigatória.'),
  dtEmissao: CampoDataDia('A data de emissão é inválida.'),
};

export const parcelasFaturamentoSchema = z.object({ tipo: campoTipo, ...camposCondicao });

export const faturarOSSchema = z
  .object({
    tipo: campoTipo,
    ...documentoFiscalSchema.shape,
    ...camposCondicao,
    // Só na NF-e das peças (a NFS-e não tem transporte).
    codTransp: z.coerce
      .number({ message: 'O código da transportadora deve ser um número.' })
      .int()
      .positive()
      .nullish(),
    dtSaida: CampoDataDia('A data de saída é inválida.').nullish(),
    fretePorConta: z
      .enum(FRETE_POR_CONTA, {
        message: `O frete por conta deve ser um destes: ${FRETE_POR_CONTA.join(', ')}.`,
      })
      .nullish(),
    infoCompl: z
      .string()
      .trim()
      .max(2000, 'As informações complementares devem ter no máximo 2000 caracteres.')
      .nullish(),
    parcelas: z
      .array(parcelaCompraSchema, { message: 'Informe as parcelas.' })
      .min(1, 'O faturamento deve ter ao menos uma parcela.'),
  })
  .superRefine((dados, ctx) => {
    ValidarParcelas(dados, ctx);

    if (dados.dtEmissao > HojeLocalDia()) {
      ctx.addIssue({
        code: 'custom',
        path: ['dtEmissao'],
        message: 'A data de emissão não pode ser futura.',
      });
    }

    if (dados.dtSaida && (dados.dtSaida < dados.dtEmissao || dados.dtSaida > HojeLocalDia())) {
      ctx.addIssue({
        code: 'custom',
        path: ['dtSaida'],
        message: 'A data de saída deve estar entre a emissão e hoje.',
      });
    }

    if (dados.tipo === 'pecas' && !dados.fretePorConta) {
      ctx.addIssue({
        code: 'custom',
        path: ['fretePorConta'],
        message: 'Informe o frete por conta da NF-e das peças.',
      });
    }
  });

export const entregarOSSchema = z.object({
  entreguePara: z
    .string({ message: 'Informe para quem a OS foi entregue.' })
    .trim()
    .min(1, 'Informe para quem a OS foi entregue.')
    .max(128, 'O nome de quem retirou deve ter no máximo 128 caracteres.'),
});

export const cancelarOSSchema = z.object({
  justificativaCancelamento: z
    .string({ message: 'Informe a justificativa do cancelamento.' })
    .trim()
    .min(1, 'Informe a justificativa do cancelamento.')
    .max(255, 'A justificativa deve ter no máximo 255 caracteres.'),
});

export type ParcelasFaturamentoInput = z.infer<typeof parcelasFaturamentoSchema>;
export type FaturarOSInput = z.infer<typeof faturarOSSchema>;
