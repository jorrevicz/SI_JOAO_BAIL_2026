import type { Column, RowData } from '@tanstack/react-table';

// Metadado das colunas do TanStack Table: `numerico` alinha à direita (cabeçalho e
// células) os valores numéricos — códigos, números de documento, quantidades,
// valores monetários e percentuais — para que os dígitos fiquem alinhados por casa.
declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    numerico?: boolean;
  }
}

// Classe CSS (definida em `Tabela`, ./style.ts) correspondente ao alinhamento da coluna.
export function classeAlinhamento<TData>(column: Column<TData, unknown>) {
  return column.columnDef.meta?.numerico ? 'numerico' : undefined;
}

// Classe CSS (definida em `Tabela`, ./style.ts) das linhas de registros inativos
// (`isActive = false`), exibidas com fundo mais escuro.
export function classeLinha(registro: unknown) {
  return (registro as { isActive?: boolean | null }).isActive === false ? 'inativo' : undefined;
}
