/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
export const up = (pgm) => {
  pgm.sql(`
  -- "ContasAPagar": Remove restricoes NOT NULL de dtBaixa e valorBaixa em Contas a Pagar

  ALTER TABLE "ContasAPagar"
    ALTER COLUMN "dtBaixa" DROP NOT NULL,
    ALTER COLUMN "valorBaixa" DROP NOT NULL;
`);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
export const down = (pgm) => {
  pgm.sql(`
  UPDATE "ContasAPagar" SET "valorBaixa" = 0 WHERE "valorBaixa" IS NULL;
  UPDATE "ContasAPagar" SET "dtBaixa" = "dtEdicao" WHERE "dtBaixa" IS NULL;

  ALTER TABLE "ContasAPagar"
    ALTER COLUMN "valorBaixa" SET NOT NULL,
    ALTER COLUMN "dtBaixa" SET NOT NULL;
`);
};
