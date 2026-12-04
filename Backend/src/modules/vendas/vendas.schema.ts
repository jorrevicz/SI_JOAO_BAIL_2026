import { z } from 'zod';
import { documentoFiscalSchema } from '../../shared/documento-fiscal/documentoFiscal.schema';

// Chave natural da venda: o documento (número, modelo, série) mais o cliente.
export const chaveVendaSchema = z.object({
  ...documentoFiscalSchema.shape,
  codCliente: z.coerce
    .number({ message: 'O cliente é obrigatório.' })
    .int()
    .positive('O cliente é obrigatório.'),
});

export type ChaveVenda = z.infer<typeof chaveVendaSchema>;
