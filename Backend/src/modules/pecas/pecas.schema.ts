import { z } from 'zod';

export const createPecaSchema = z.object({
  peca: z
    .string({
      message: 'O nome da peça é obrigatório.',
    })
    .trim()
    .min(1, 'Informe o nome da peça.')
    .max(20, 'O nome da peça deve ter no máximo 20 caracteres.'),
  // Produto vendido quando a peça é faturada pela OS (estoque e NF-e de saída).
  codProduto: z.coerce
    .number({ message: 'O produto vinculado é obrigatório.' })
    .int()
    .positive('O produto vinculado é obrigatório.'),
});

export const updatePecaSchema = createPecaSchema.extend({
  isActive: z.boolean(),
});

export type CreatePecaInput = z.infer<typeof createPecaSchema>;
export type UpdatePecaInput = z.infer<typeof updatePecaSchema>;
