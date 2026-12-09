/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * Ordem da checklist padrão: definida no cadastro de Procedimentos (página Procedimentos) e
 * copiada para toda OS aberta. Os existentes recebem a ordem do código.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE "Procedimentos" ADD COLUMN "ordem" INTEGER;

    UPDATE "Procedimentos" procedimento
    SET    "ordem" = numerado."posicao"
    FROM ( SELECT "codProcedimento",
                  ROW_NUMBER() OVER ( ORDER BY "codProcedimento" ) AS "posicao"
           FROM   "Procedimentos" ) numerado
    WHERE  numerado."codProcedimento" = procedimento."codProcedimento";

    ALTER TABLE "Procedimentos" ALTER COLUMN "ordem" SET NOT NULL;
    ALTER TABLE "Procedimentos"
      ADD CONSTRAINT "Procedimentos_ordem_check" CHECK ( "ordem" > 0 );
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`ALTER TABLE "Procedimentos" DROP COLUMN "ordem";`);
};
