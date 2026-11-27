/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * `Produtos`: `custoProd`, `estoque`, `precoVenda`, `pesoBruto` e `pesoLiq` passam a ser
 * anuláveis — o produto pode ser cadastrado sem custo inicial, estoque inicial, preço de
 * venda ou pesos (o valor nulo significa "não informado"). Os valores já gravados são
 * mantidos; os `DEFAULT 0` de `estoque` e `custoProd` continuam valendo para inserções que
 * omitem a coluna.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
export const up = ( pgm ) => {
  pgm.sql ( `
    ALTER TABLE "Produtos"
      ALTER COLUMN "custoProd"  DROP NOT NULL,
      ALTER COLUMN "estoque"    DROP NOT NULL,
      ALTER COLUMN "precoVenda" DROP NOT NULL,
      ALTER COLUMN "pesoBruto"  DROP NOT NULL,
      ALTER COLUMN "pesoLiq"    DROP NOT NULL;
  ` );
};

/**
 * Reverter exige backfill dos nulos antes de voltar o NOT NULL (mesmos valores de
 * preenchimento usados em `campos-obrigatorios`: 0).
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
export const down = ( pgm ) => {
  pgm.sql ( `
    UPDATE "Produtos" SET "custoProd"  = 0 WHERE "custoProd"  IS NULL;
    UPDATE "Produtos" SET "estoque"    = 0 WHERE "estoque"    IS NULL;
    UPDATE "Produtos" SET "precoVenda" = 0 WHERE "precoVenda" IS NULL;
    UPDATE "Produtos" SET "pesoBruto"  = 0 WHERE "pesoBruto"  IS NULL;
    UPDATE "Produtos" SET "pesoLiq"    = 0 WHERE "pesoLiq"    IS NULL;

    ALTER TABLE "Produtos"
      ALTER COLUMN "custoProd"  SET NOT NULL,
      ALTER COLUMN "estoque"    SET NOT NULL,
      ALTER COLUMN "precoVenda" SET NOT NULL,
      ALTER COLUMN "pesoBruto"  SET NOT NULL,
      ALTER COLUMN "pesoLiq"    SET NOT NULL;
  ` );
};
