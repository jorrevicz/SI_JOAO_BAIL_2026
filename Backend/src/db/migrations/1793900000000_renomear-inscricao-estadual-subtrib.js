/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * Padroniza o nome da inscrição estadual de substituição tributária com o sufixo `SubTrib`,
 * como já ocorre em `Fornecedores.inscEstSubTrib`.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = ( pgm ) => {
  pgm.sql ( `
    ALTER TABLE "Clientes"        RENAME COLUMN "inscEstCl"     TO "inscEstClSubTrib";
    ALTER TABLE "Transportadoras" RENAME COLUMN "inscEstTransp" TO "inscEstTranspSubTrib";
  ` );
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = ( pgm ) => {
  pgm.sql ( `
    ALTER TABLE "Clientes"        RENAME COLUMN "inscEstClSubTrib"     TO "inscEstCl";
    ALTER TABLE "Transportadoras" RENAME COLUMN "inscEstTranspSubTrib" TO "inscEstTransp";
  ` );
};
