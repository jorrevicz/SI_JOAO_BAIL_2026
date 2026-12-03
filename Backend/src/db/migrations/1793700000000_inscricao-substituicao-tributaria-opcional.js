/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * `Fornecedores.inscEstSubTrib` (Inscrição Estadual de Substituição Tributária) só se aplica a
 * pessoa jurídica e passa a ser opcional. Valores de pessoas físicas são apagados.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = ( pgm ) => {
  pgm.sql ( `
    ALTER TABLE "Fornecedores" ALTER COLUMN "inscEstSubTrib" DROP NOT NULL;
    UPDATE "Fornecedores" SET "inscEstSubTrib" = NULL WHERE "tipoPessoa" = 'FISICA';
  ` );
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = ( pgm ) => {
  pgm.sql ( `
    UPDATE "Fornecedores" SET "inscEstSubTrib" = '000000000000' WHERE "inscEstSubTrib" IS NULL;
    ALTER TABLE "Fornecedores" ALTER COLUMN "inscEstSubTrib" SET NOT NULL;
  ` );
};
