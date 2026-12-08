import { z } from 'zod';
import {
  documentoFiscalSchema,
  CampoDataDia,
  HojeLocalDia,
} from '../../shared/documento-fiscal/documentoFiscal.schema';
import { CampoDecimal, parcelaCompraSchema, ValidarParcelas } from '../compras/compras.schema';
import { camposNotaDaCompra } from '../notas-fiscais/notasFiscais.schema';

// O preço e a unidade do item não são informados (vêm do cadastro do produto): campos extras são descartados pelo Zod.
const itemVendaSchema = z.object({
  codProduto: z.coerce
    .number({ message: 'O produto do item é obrigatório.' })
    .int()
    .positive('O produto do item é obrigatório.'),
  quantidade: z.coerce
    .number({ message: 'A quantidade deve ser um número inteiro.' })
    .int('A quantidade deve ser um número inteiro.')
    .positive('A quantidade deve ser maior que zero.')
    .max(99999, 'A quantidade máxima por item é 99.999.'),
  // Desconto por unidade, como em Compras.
  desconto: CampoDecimal('O desconto'),
});

const camposTotais = {
  frete: CampoDecimal('O frete'),
  seguro: CampoDecimal('O seguro'),
  despesas: CampoDecimal('As outras despesas'),
  itens: z
    .array(itemVendaSchema, { message: 'Informe os produtos da venda.' })
    .min(1, 'A venda deve ter ao menos um produto.'),
};

const camposCondicao = {
  codCondDePag: z.coerce
    .number({ message: 'A condição de pagamento é obrigatória.' })
    .int()
    .positive('A condição de pagamento é obrigatória.'),
  dtEmissao: CampoDataDia('A data de emissão é inválida.'),
};

function ValidarProdutosUnicos(
  dados: { itens: { codProduto: number }[] },
  ctx: z.RefinementCtx
): void {
  if (new Set(dados.itens.map((item) => item.codProduto)).size !== dados.itens.length) {
    ctx.addIssue({
      code: 'custom',
      path: ['itens'],
      message: 'Cada produto pode aparecer uma única vez na venda.',
    });
  }
}

export const simularVendaSchema = z.object(camposTotais).superRefine(ValidarProdutosUnicos);

export const gerarParcelasVendaSchema = z
  .object({ ...camposCondicao, ...camposTotais })
  .superRefine(ValidarProdutosUnicos);

// Chave natural da venda, informada pelo usuário como na compra.
export const chaveVendaSchema = z.object({
  ...documentoFiscalSchema.shape,
  codCliente: z.coerce
    .number({ message: 'O cliente é obrigatório.' })
    .int()
    .positive('O cliente é obrigatório.'),
});

export const createVendaSchema = z
  .object({
    ...chaveVendaSchema.shape,
    codTransp: z.coerce
      .number({ message: 'O código da transportadora deve ser um número.' })
      .int()
      .positive()
      .nullish(),
    ...camposCondicao,
    dtSaida: CampoDataDia('A data de saída é inválida.').nullish(),
    ...camposTotais,
    parcelas: z
      .array(parcelaCompraSchema, { message: 'Informe as parcelas da venda.' })
      .min(1, 'A venda deve ter ao menos uma parcela.'),
    ...camposNotaDaCompra,
  })
  .superRefine((dados, ctx) => {
    ValidarProdutosUnicos(dados, ctx);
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
  });

export type SimularVendaInput = z.infer<typeof simularVendaSchema>;
export type GerarParcelasVendaInput = z.infer<typeof gerarParcelasVendaSchema>;
export type CreateVendaInput = z.infer<typeof createVendaSchema>;
