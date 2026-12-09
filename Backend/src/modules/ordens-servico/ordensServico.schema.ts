import { z } from 'zod';

// Texto opcional: vazio vira null (o formulário envia '' quando o campo fica em branco).
const TextoOpcional = (rotulo: string, maximo: number) =>
  z
    .string()
    .trim()
    .max(maximo, `${rotulo} deve ter no máximo ${maximo} caracteres.`)
    .nullish()
    .transform((valor) => valor || null);

// Texto obrigatório da ficha do equipamento, com mensagem em português que cita o campo —
// o erro chega ao Frontend pela chave `equipamento` (o `validate` usa o 1º segmento).
const TextoFicha = (campo: string, maximo: number) =>
  z
    .string({ message: `Informe ${campo} do equipamento.` })
    .trim()
    .min(1, `Informe ${campo} do equipamento.`)
    .max(
      maximo,
      `${campo[0].toUpperCase()}${campo.slice(1)} do equipamento deve ter no máximo ${maximo} caracteres.`
    );

const aparelhoSchema = z.object({
  aparelho: TextoOpcional('O nome do aparelho', 80),
  serie: TextoOpcional('A série', 25),
  // Modelo e garantia são opcionais: nem sempre conhecidos no balcão.
  modelo: TextoOpcional('O modelo', 50),
  voltagem: z
    .string({ message: 'A voltagem é obrigatória.' })
    .trim()
    .min(1, 'Informe a voltagem.')
    .max(6, 'A voltagem deve ter no máximo 6 caracteres.'),
  garantia: TextoOpcional('A garantia', 20),
});

const equipamentoSchema = z.object({
  equipamento: TextoFicha('a descrição', 80),
  grupoUser: TextoOpcional('O grupo de usuários', 40),
  // Aceita qualquer texto, inclusive números da versão (ex.: "WINDOWS 10").
  soEq: TextoFicha('o sistema operacional', 20),
  socketEq: TextoFicha('o socket', 15),
  memoriaRam: TextoFicha('a memória RAM', 15),
  tipoOffice: TextoFicha('o tipo de Office', 15),
  placaMae: TextoFicha('a placa-mãe', 20),
  bios: TextoFicha('a BIOS', 15),
  capacidadeRam: TextoFicha('a capacidade de RAM', 10),
  possuiSSD: z.boolean().default(false),
  possuiHD: z.boolean().default(false),
  capacidadeArmz: TextoFicha('a capacidade de armazenamento', 8),
  usoArmz: TextoFicha('o uso de armazenamento', 8),
});

/**
 * Estrutura da checklist de uma OS: só define QUAIS procedimentos entram e em que
 * ORDEM (RN009). Não carrega dados de checagem — quem preenche isso é
 * `registrarDiagnosticoOS()`, sobre uma linha já existente.
 */
export const procedimentoEstruturaOdSSchema = z.object({
  codProcedimento: z.coerce.number({ message: 'O procedimento é obrigatório.' }).int().positive(),
  ordem: z.coerce.number({ message: 'A ordem é obrigatória.' }).int().positive(),
});

export const definirProcedimentosSchema = z.object({
  procedimentos: z
    .array(procedimentoEstruturaOdSSchema)
    .default([])
    .refine(
      (itens) => new Set(itens.map((item) => item.codProcedimento)).size === itens.length,
      'A lista de procedimentos não pode repetir o mesmo procedimento.'
    )
    .refine(
      (itens) => new Set(itens.map((item) => item.ordem)).size === itens.length,
      'A lista de procedimentos não pode repetir a mesma ordem.'
    ),
});

/**
 * Checagem de um procedimento já presente na checklist da OS (RN009/RN010) —
 * preenchida no diagnóstico, nunca adiciona nem remove itens da lista.
 */
export const procedimentoOdSSchema = z
  .object({
    codProcedimento: z.coerce.number({ message: 'O procedimento é obrigatório.' }).int().positive(),
    posicao: z
      .string()
      .trim()
      .max(8, 'A posição deve ter no máximo 8 caracteres.')
      .nullish()
      .transform((posicao) => posicao || null),
    checagem: z.boolean({ message: 'A checagem é obrigatória.' }),
    dthFim: z.coerce.date({ message: 'A data/hora da checagem é obrigatória.' }),
    obsProcedimento: z.string().trim().max(244).nullish(),
  })
  .refine((item) => item.checagem === true || (item.obsProcedimento?.trim().length ?? 0) > 0, {
    message: 'Observação é obrigatória quando a checagem não é confirmada.',
    path: ['obsProcedimento'],
  });

export const abrirOrdemServicoSchema = z.object({
  codCliente: z.coerce.number({ message: 'O cliente é obrigatório.' }).int().positive(),
  atendente: z
    .string({ message: 'O atendente é obrigatório.' })
    .trim()
    .min(1, 'Informe o atendente.')
    .max(128),
  acessorio: z.string().trim().max(80).nullish(),
  defeito: z
    .string({ message: 'O defeito relatado é obrigatório.' })
    .trim()
    .min(1, 'Informe o defeito relatado.')
    .max(80),
  obsBalcao: z.string().trim().max(244).nullish(),
  tipoOdS: z
    .string({ message: 'O tipo da OS é obrigatório.' })
    .trim()
    .min(1, 'Informe o tipo da OS.')
    .max(14),
  solicitante: z.string().trim().max(128).nullish(),
  aparelho: aparelhoSchema,
});

export const orcamentoPecaOdSSchema = z.object({
  codPeca: z.coerce.number({ message: 'A peça é obrigatória.' }).int().positive(),
  vlrPv: z.coerce
    .string({ message: 'O valor de venda deve ser uma string decimal.' })
    .regex(/^[0-9]+\.[0-9]{2}$/, 'O valor de venda deve ser um decimal (ex: 89.90).')
    .refine((valor) => Number(valor) > 0, 'O valor de venda deve ser maior que zero.'),
  // Decisão do cliente marcada no próprio diagnóstico (checkbox); ausente = pendente.
  aprovado: z
    .boolean({ message: 'A aprovação da peça deve ser verdadeiro ou falso.' })
    .default(false),
});

export const registrarDiagnosticoSchema = z.object({
  historicoManutencao: z.string().trim().max(2000).nullish(),
  procedimentos: z.array(procedimentoOdSSchema).default([]),
  orcamentoPecas: z.array(orcamentoPecaOdSSchema).default([]),
  // Ficha técnica da máquina, levantada na inspeção — opcional: sem ela a OS segue sem Equipamento.
  equipamento: equipamentoSchema.nullish(),
});

export const servicoOdSSchema = z.object({
  codServico: z.coerce.number({ message: 'O serviço é obrigatório.' }).int().positive(),
  qtdServico: z.coerce
    .number({ message: 'A quantidade é obrigatória.' })
    .int()
    .positive('A quantidade deve ser maior que zero.'),
  // Responsável pelo serviço nesta execução — definido a cada lançamento, não no catálogo.
  codFuncionario: z.coerce
    .number({ message: 'O técnico responsável pelo serviço é obrigatório.' })
    .int()
    .positive('O técnico responsável pelo serviço é obrigatório.'),
});

export const registrarExecucaoSchema = z.object({
  servicos: z.array(servicoOdSSchema).default([]),
  obsTecnica: z.string().trim().max(244).nullish(),
});

export const substituirPecaOdSSchema = z.object({
  codPeca: z.coerce.number({ message: 'A peça é obrigatória.' }).int().positive(),
  qtdPeca: z.coerce
    .number({ message: 'A quantidade é obrigatória.' })
    .int()
    .positive('A quantidade deve ser maior que zero.'),
  vlrUnitarioPeca: z.coerce
    .number({ message: 'O valor unitário é obrigatório.' })
    .positive('O valor unitário deve ser maior que zero.')
    .multipleOf(0.01, 'O valor unitário deve ter no máximo 2 casas decimais.'),
});

export const registrarSubstituicaoPecasSchema = z.object({
  pecas: z.array(substituirPecaOdSSchema).default([]),
});

export type AbrirOrdemServicoInput = z.infer<typeof abrirOrdemServicoSchema>;
export type RegistrarDiagnosticoInput = z.infer<typeof registrarDiagnosticoSchema>;
export type ProcedimentoOdSItem = z.infer<typeof procedimentoOdSSchema>;
export type DefinirProcedimentosInput = z.infer<typeof definirProcedimentosSchema>;
export type ProcedimentoEstruturaOdSItem = z.infer<typeof procedimentoEstruturaOdSSchema>;
export type RegistrarExecucaoInput = z.infer<typeof registrarExecucaoSchema>;
export type ServicoOdSItem = z.infer<typeof servicoOdSSchema>;
export type OrcamentoPecaOdSItem = z.infer<typeof orcamentoPecaOdSSchema>;
export type RegistrarSubstituicaoPecasInput = z.infer<typeof registrarSubstituicaoPecasSchema>;
export type SubstituirPecaOdSItem = z.infer<typeof substituirPecaOdSSchema>;
