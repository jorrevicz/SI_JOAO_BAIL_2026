import { z } from 'zod';
import {
  documentoFiscalSchema,
  CampoDataDia,
  HojeLocalDia,
} from '../../shared/documento-fiscal/documentoFiscal.schema';

// Chave natural da conta: o documento (número, modelo, série) mais o cliente e a parcela.
export const chaveContaAReceberSchema = z.object({
  ...documentoFiscalSchema.shape,
  parcela: z.coerce.number({ message: 'O código da parcela deve ser um número.' }).int().positive(),
  codCliente: z.coerce
    .number({ message: 'O código do cliente deve ser um número.' })
    .int()
    .positive(),
});

export type ChaveContaAReceber = z.infer<typeof chaveContaAReceberSchema>;

// A conta não é cadastrada nem cancelada pela API: nasce em aberto pela origem e só recebe a baixa.
// Prévia do valor total (valor + juro + multa − desconto): só os campos que entram na conta.
export const calcularTotalContaSchema = z.object({
  valor: z.coerce
    .string({ message: 'O valor da conta deve ser uma string decimal.' })
    .regex(/^[0-9]+\.[0-9]{2}$/, 'O valor da conta deve ser um decimal e positivo.')
    .refine(
      (valor) => !/^[0-9]+\.[0-9]{2}$/.test(valor) || Number(valor) > 0,
      'O valor da conta deve ser maior que zero.'
    ),
  juro: z.coerce
    .string({ message: 'O valor do juro deve ser uma string decimal.' })
    .regex(/^[0-9]+\.[0-9]{2}$/, 'O valor do juro deve ser um decimal e positivo.'),
  multa: z.coerce
    .string({ message: 'O valor da multa deve ser uma string decimal.' })
    .regex(/^[0-9]+\.[0-9]{2}$/, 'O valor da multa deve ser um decimal e positivo.'),
  desconto: z.coerce
    .string({ message: 'O valor do desconto deve ser uma string decimal.' })
    .regex(/^[0-9]+\.[0-9]{2}$/, 'O valor do desconto deve ser um decimal e positivo.'),
});

// A baixa registra um recebimento já feito: a data não pode ser posterior a hoje.
export const baixarContaAReceberSchema = z.object({
  dtBaixa: CampoDataDia('A data da baixa é inválida').refine(
    (dtBaixa) => dtBaixa <= HojeLocalDia(),
    'A data da baixa não pode ser futura.'
  ),
});
