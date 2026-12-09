import postgres from 'postgres';
import sql from '../lib/db';
import { HojeLocalDia } from '../shared/documento-fiscal/documentoFiscal.schema';

// O login ainda não existe (EP-10): o `authMiddleware` fixa o usuário 1, e o seed faz o mesmo.
export const CODIGO_USUARIO = 1;

export type Valores = Record<string, string | number | boolean | null>;

/**
 * Dia (AAAA-MM-DD) relativo a hoje no calendário puro: `DiaRelativo(-30)` é 30 dias atrás.
 * As datas do seed são relativas para que vencidas, a vencer e do dia continuem coerentes
 * qualquer que seja o dia em que o seed rode.
 */
export function DiaRelativo(dias: number): string {
  const [ano, mes, dia] = HojeLocalDia().split('-').map(Number);

  return new Date(Date.UTC(ano, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

/**
 * Cria o registro se a chave natural ainda não existe e devolve o código.
 * - `chave`: colunas que identificam o registro (também gravadas na criação);
 * - `demais`: colunas gravadas na criação **e** reaplicadas quando o registro já existe
 *   (mantém o seed corrigindo registros de execuções antigas);
 * - `soNaCriacao`: colunas que o seed nunca reescreve depois de criado — estoque, custos e
 *   preço de venda do produto são movimentados pelo sistema e não podem voltar ao valor inicial.
 */
export async function Garantir(
  tabela: string,
  colunaCodigo: string,
  chave: Valores,
  demais: Valores = {},
  soNaCriacao: Valores = {}
): Promise<number> {
  const condicoes = Object.entries(chave).map(
    ([coluna, valor]) => sql`${sql(coluna)} = ${valor as string}`
  );
  const filtro = condicoes.reduce<postgres.PendingQuery<postgres.Row[]>>(
    (acumulado, condicao) => sql`${acumulado} AND ${condicao}`,
    sql`TRUE`
  );

  const [existente] = await sql`
    SELECT ${sql(colunaCodigo)} AS codigo FROM ${sql(tabela)} WHERE ${filtro} LIMIT 1
  `;

  if (existente) {
    if (Object.keys(demais).length > 0) {
      await sql`UPDATE ${sql(tabela)} SET ${sql(demais)} WHERE ${filtro}`;
    }

    return Number(existente.codigo);
  }

  const [criado] = await sql`
    INSERT INTO ${sql(tabela)} ${sql({ ...chave, ...demais, ...soNaCriacao })}
    RETURNING ${sql(colunaCodigo)} AS codigo
  `;

  return Number(criado.codigo);
}

/** Código de um registro já semeado, por coluna única; falha alto se a ordem do seed estiver errada. */
export async function Buscar(
  tabela: string,
  colunaCodigo: string,
  colunaChave: string,
  valor: string
): Promise<number> {
  const [registro] = await sql`
    SELECT ${sql(colunaCodigo)} AS codigo FROM ${sql(tabela)}
    WHERE ${sql(colunaChave)} = ${valor} LIMIT 1
  `;

  if (!registro) {
    throw new Error(`${tabela}: "${valor}" não encontrado — confira a ordem do seed.`);
  }

  return Number(registro.codigo);
}
