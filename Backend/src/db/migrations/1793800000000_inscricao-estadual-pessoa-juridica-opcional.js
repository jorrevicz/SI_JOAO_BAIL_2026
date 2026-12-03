/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * A inscrição estadual de Clientes (`inscEstCl`) e Transportadoras (`inscEstTransp`, já
 * anulável) só se aplica a pessoa jurídica e é opcional. Valores de pessoas físicas são apagados.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = ( pgm ) => {
  pgm.sql ( `
    ALTER TABLE "Clientes" ALTER COLUMN "inscEstCl" DROP NOT NULL;
    UPDATE "Clientes" SET "inscEstCl" = NULL WHERE "tipoPessoa" = 'FISICA';
    UPDATE "Transportadoras" SET "inscEstTransp" = NULL WHERE "tipoPessoa" = 'FISICA';
  ` );
};

/**
 * Os valores apagados das pessoas físicas não são recuperáveis.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = ( pgm ) => {
  pgm.sql ( `
    UPDATE "Clientes" SET "inscEstCl" = '000000000000' WHERE "inscEstCl" IS NULL;
    ALTER TABLE "Clientes" ALTER COLUMN "inscEstCl" SET NOT NULL;
  ` );
};
