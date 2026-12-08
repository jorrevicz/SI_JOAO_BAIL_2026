/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * T-143: a conta a receber passa a ser gerada pela origem e a nascer em aberto, como a conta a
 * pagar — a baixa é registrada depois.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE "ContasAReceber"
      ALTER COLUMN "dtBaixa" DROP NOT NULL,
      ALTER COLUMN "valorBaixa" DROP NOT NULL;
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`
    UPDATE "ContasAReceber" SET "valorBaixa" = 0 WHERE "valorBaixa" IS NULL;
    UPDATE "ContasAReceber" SET "dtBaixa" = "dtEdicao" WHERE "dtBaixa" IS NULL;

    ALTER TABLE "ContasAReceber"
      ALTER COLUMN "valorBaixa" SET NOT NULL,
      ALTER COLUMN "dtBaixa" SET NOT NULL;
  `);
};
