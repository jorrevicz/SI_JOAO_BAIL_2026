/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * A condição de pagamento do cliente passa a ser obrigatória, como a do fornecedor: a venda
 * pré-preenche a condição a partir do cliente. Clientes sem condição recebem a condição
 * "À VISTA" (ou, na falta dela, a de menor código).
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    UPDATE "Clientes"
       SET "codCondDePag" = COALESCE(
             ( SELECT "codCondDePag" FROM "CondicaoDePagamento"
                WHERE "descricao" = 'À VISTA' ORDER BY "codCondDePag" LIMIT 1 ),
             ( SELECT MIN("codCondDePag") FROM "CondicaoDePagamento" )
           )
     WHERE "codCondDePag" IS NULL;

    ALTER TABLE "Clientes" ALTER COLUMN "codCondDePag" SET NOT NULL;
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`ALTER TABLE "Clientes" ALTER COLUMN "codCondDePag" DROP NOT NULL;`);
};
