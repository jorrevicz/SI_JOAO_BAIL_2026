/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

const AUDITORIA = `
        "dtCriacao"     TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "dtEdicao"      TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "codUser"       INTEGER`;

const CHAVE = `
        "modelo"        VARCHAR(2)     NOT NULL,
        "numero"        VARCHAR(9)     NOT NULL,
        "serie"         VARCHAR(2)     NOT NULL,
        "codCliente"    INTEGER        NOT NULL`;

/**
 * Lote OS-C (revisado): a OS é faturada pelo módulo de Vendas. Cada OS gera até duas vendas —
 * uma das peças substituídas (NF-e de saída, baixa o estoque do produto vinculado à peça) e
 * uma dos serviços (NFS-e) — e cada venda gera as próprias Contas a Receber.
 *
 * - "Pecas"."codProduto": a peça é vendida como o produto vinculado (estoque e NF-e). As peças
 *   existentes ganham um produto com o mesmo nome.
 * - "Vendas"."numOdS" e "ContasAReceber"."numOdS": OS de origem (anulável — venda avulsa).
 * - "VendaServico": itens de serviço da venda (uma venda tem só produtos ou só serviços).
 * - "NFSeSaidas"/"ServicoNfseSaidas": nota de serviço, com as chaves da venda.
 * - "OrdemDeServicos"."justificativaCancelamento": o cancelamento da OS cancela as vendas.
 * - Saem "ParcelasOdS" e "OrdemDeServicos"."codCondDePag" (T-142): condição e parcelas são
 *   escolhidas em cada venda gerada.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE "Pecas" ADD COLUMN "codProduto" INTEGER;

    DO $$
    DECLARE
      registro RECORD;
      novoProduto INTEGER;
    BEGIN
      FOR registro IN SELECT "codPeca", "peca", "codUser" FROM "Pecas" ORDER BY "codPeca" LOOP
        INSERT INTO "Produtos" ( "produto", "undProduto", "codUser" )
        VALUES ( registro."peca", 'UN', registro."codUser" )
        RETURNING "codProd" INTO novoProduto;

        UPDATE "Pecas" SET "codProduto" = novoProduto WHERE "codPeca" = registro."codPeca";
      END LOOP;
    END $$;

    ALTER TABLE "Pecas" ALTER COLUMN "codProduto" SET NOT NULL;
    ALTER TABLE "Pecas"
      ADD CONSTRAINT "Pecas_codProduto_fkey" FOREIGN KEY ( "codProduto" )
      REFERENCES "Produtos" ( "codProd" ) ON UPDATE CASCADE ON DELETE RESTRICT;
    CREATE INDEX "Pecas_codProduto_idx" ON "Pecas" ( "codProduto" );

    ALTER TABLE "Vendas" ADD COLUMN "numOdS" INTEGER;
    ALTER TABLE "Vendas"
      ADD CONSTRAINT "Vendas_numOdS_fkey" FOREIGN KEY ( "numOdS" )
      REFERENCES "OrdemDeServicos" ( "numOdS" ) ON UPDATE CASCADE ON DELETE RESTRICT;
    CREATE INDEX "Vendas_numOdS_idx" ON "Vendas" ( "numOdS" );

    ALTER TABLE "ContasAReceber" ADD COLUMN "numOdS" INTEGER;
    ALTER TABLE "ContasAReceber"
      ADD CONSTRAINT "ContasAReceber_numOdS_fkey" FOREIGN KEY ( "numOdS" )
      REFERENCES "OrdemDeServicos" ( "numOdS" ) ON UPDATE CASCADE ON DELETE RESTRICT;
    CREATE INDEX "ContasAReceber_numOdS_idx" ON "ContasAReceber" ( "numOdS" );

    CREATE TABLE "VendaServico"
    (
        "numero"        VARCHAR(9)     NOT NULL,
        "modelo"        VARCHAR(2)     NOT NULL,
        "serie"         VARCHAR(2)     NOT NULL,
        "codCliente"    INTEGER        NOT NULL,
        "codServico"    INTEGER        NOT NULL,
        "quantidade"    INTEGER        NOT NULL,
        "valorUnitario" DECIMAL(10,2)  NOT NULL,${AUDITORIA},
        CONSTRAINT "VendaServico_pkey"
            PRIMARY KEY ( "numero", "modelo", "serie", "codCliente", "codServico" ),
        CONSTRAINT "VendaServico_venda_fkey"
            FOREIGN KEY ( "numero", "modelo", "serie", "codCliente" )
            REFERENCES "Vendas" ( "numero", "modelo", "serie", "codCliente" )
            ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT "VendaServico_codServico_fkey" FOREIGN KEY ( "codServico" )
            REFERENCES "Servicos" ( "codServico" ) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT "VendaServico_quantidade_check" CHECK ( "quantidade" > 0 )
    );

    CREATE TABLE "NFSeSaidas"
    (${CHAVE},
        "dtEmissao"     DATE           NOT NULL,
        "infoCompl"     VARCHAR(2000),
        "justificativaCancelamento" VARCHAR(255),
        "isActive"      BOOLEAN        NOT NULL DEFAULT true,${AUDITORIA},
        CONSTRAINT "NFSeSaidas_pkey" PRIMARY KEY ( "modelo", "numero", "serie", "codCliente" ),
        CONSTRAINT "NFSeSaidas_documento_key" UNIQUE ( "modelo", "serie", "numero" ),
        CONSTRAINT "NFSeSaidas_venda_fkey"
            FOREIGN KEY ( "numero", "modelo", "serie", "codCliente" )
            REFERENCES "Vendas" ( "numero", "modelo", "serie", "codCliente" )
            ON UPDATE CASCADE ON DELETE RESTRICT
    );

    CREATE TABLE "ServicoNfseSaidas"
    (${CHAVE},
        "codServico"    INTEGER        NOT NULL,
        "quantidade"    INTEGER        NOT NULL,
        "valorUnitario" DECIMAL(10,2)  NOT NULL,${AUDITORIA},
        CONSTRAINT "ServicoNfseSaidas_pkey"
            PRIMARY KEY ( "modelo", "numero", "serie", "codCliente", "codServico" ),
        CONSTRAINT "ServicoNfseSaidas_nota_fkey"
            FOREIGN KEY ( "modelo", "numero", "serie", "codCliente" )
            REFERENCES "NFSeSaidas" ( "modelo", "numero", "serie", "codCliente" )
            ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT "ServicoNfseSaidas_codServico_fkey" FOREIGN KEY ( "codServico" )
            REFERENCES "Servicos" ( "codServico" ) ON UPDATE CASCADE ON DELETE RESTRICT
    );

    ALTER TABLE "OrdemDeServicos" ADD COLUMN "justificativaCancelamento" VARCHAR(255);

    DROP TABLE "ParcelasOdS";
    ALTER TABLE "OrdemDeServicos" DROP COLUMN "codCondDePag";
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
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
        "dtVencimento"  DATE           NOT NULL,${AUDITORIA},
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

    ALTER TABLE "OrdemDeServicos" DROP COLUMN "justificativaCancelamento";

    DROP TABLE "ServicoNfseSaidas";
    DROP TABLE "NFSeSaidas";
    DROP TABLE "VendaServico";

    ALTER TABLE "ContasAReceber" DROP COLUMN "numOdS";
    ALTER TABLE "Vendas" DROP COLUMN "numOdS";

    ALTER TABLE "Pecas" DROP COLUMN "codProduto";
  `);
};
