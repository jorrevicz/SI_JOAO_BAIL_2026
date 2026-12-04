/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * Lote OS-C (T-142): prepara o encerramento da OS.
 *
 * "OrdemDeServicos"."codCondDePag": condição de pagamento escolhida no encerramento —
 * anulável, pois a OS em andamento ainda não tem.
 *
 * "ParcelasOdS": parcelas próprias da OS, no padrão de "CompraParcelas" (ajustáveis só ali,
 * sem alterar a condição de pagamento; filha embutida, sem `isActive`). O vencimento é data
 * de negócio, só com o dia.
 *
 * Os estados finais de `situacao` não exigem DDL (domínio fechado no Backend) e o valor total
 * não é persistido (3FN).
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE "OrdemDeServicos" ADD COLUMN "codCondDePag" INTEGER;
    ALTER TABLE "OrdemDeServicos"
      ADD CONSTRAINT "OrdemDeServicos_codCondDePag_fkey" FOREIGN KEY ( "codCondDePag" )
      REFERENCES "CondicaoDePagamento" ( "codCondDePag" )
      ON UPDATE CASCADE ON DELETE RESTRICT;

    CREATE TABLE "ParcelasOdS"
    (
        "numOdS"        INTEGER        NOT NULL,
        "numParcela"    INTEGER        NOT NULL,
        "codFormaDePag" INTEGER        NOT NULL,
        "valor"         DECIMAL(10,2)  NOT NULL,
        "dtVencimento"  DATE           NOT NULL,
        "dtCriacao"     TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "dtEdicao"      TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "codUser"       INTEGER,
        CONSTRAINT "ParcelasOdS_pkey" PRIMARY KEY ( "numOdS", "numParcela" ),
        CONSTRAINT "ParcelasOdS_numOdS_fkey"
            FOREIGN KEY ( "numOdS" ) REFERENCES "OrdemDeServicos" ( "numOdS" )
            ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT "ParcelasOdS_codFormaDePag_fkey"
            FOREIGN KEY ( "codFormaDePag" ) REFERENCES "FormaDePagamento" ( "codFormaDePag" )
            ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT "ParcelasOdS_numParcela_check" CHECK ( "numParcela" > 0 ),
        CONSTRAINT "ParcelasOdS_valor_check" CHECK ( "valor" > 0 )
    );

    CREATE INDEX "ParcelasOdS_codFormaDePag_idx" ON "ParcelasOdS" ( "codFormaDePag" );
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE "ParcelasOdS";
    ALTER TABLE "OrdemDeServicos" DROP COLUMN "codCondDePag";
  `);
};
