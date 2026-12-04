/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * Valores unitários da OS:
 *
 * "SubstituirPecasOdS"."vlrUnitarioPeca" era INTEGER e não guardava centavos.
 *
 * "ServicosOdS"."vlrUnitario": preço do serviço no momento do lançamento, para que mudanças no
 * catálogo não alterem o valor de uma OS já registrada. As linhas existentes recebem o preço
 * atual do catálogo.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE "SubstituirPecasOdS" ALTER COLUMN "vlrUnitarioPeca" TYPE DECIMAL(10,2);

    ALTER TABLE "ServicosOdS" ADD COLUMN "vlrUnitario" DECIMAL(10,2);

    UPDATE "ServicosOdS" servicoOdS
    SET    "vlrUnitario" = servico."valor"
    FROM   "Servicos" servico
    WHERE  servico."codServico" = servicoOdS."codServico";

    ALTER TABLE "ServicosOdS" ALTER COLUMN "vlrUnitario" SET NOT NULL;
  `);
};

/**
 * Os centavos das peças são perdidos (arredondamento) ao voltar para INTEGER.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`
    ALTER TABLE "ServicosOdS" DROP COLUMN "vlrUnitario";
    ALTER TABLE "SubstituirPecasOdS" ALTER COLUMN "vlrUnitarioPeca" TYPE INTEGER;
  `);
};
