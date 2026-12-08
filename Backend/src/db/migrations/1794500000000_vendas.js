/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

const AUDITORIA = `
        "dtCriacao"     TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "dtEdicao"      TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "codUser"       INTEGER`;

const CHAVE = `
        "numero"        VARCHAR(9)     NOT NULL,
        "modelo"        VARCHAR(2)     NOT NULL,
        "serie"         VARCHAR(2)     NOT NULL,
        "codCliente"    INTEGER        NOT NULL`;

const FK_VENDA = (tabela) => `
        CONSTRAINT "${tabela}_venda_fkey"
            FOREIGN KEY ( "numero", "modelo", "serie", "codCliente" )
            REFERENCES "Vendas" ( "numero", "modelo", "serie", "codCliente" )
            ON UPDATE CASCADE ON DELETE RESTRICT`;

/**
 * T-151: vendas no modelo de Compras (sem rascunho e sem valores calculados). O cliente entra
 * na chave, mas o documento é emitido pela própria empresa: ("modelo", "serie", "numero") não
 * se repete entre clientes.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE "Vendas"
    (${CHAVE},
        "codTransp"     INTEGER,
        "codCondDePag"  INTEGER        NOT NULL,
        "dtEmissao"     DATE           NOT NULL,
        "dtSaida"       DATE,
        "frete"         DECIMAL(10,2)  NOT NULL DEFAULT 0,
        "seguro"        DECIMAL(10,2)  NOT NULL DEFAULT 0,
        "despesas"      DECIMAL(10,2)  NOT NULL DEFAULT 0,
        "justificativaCancelamento" VARCHAR(255),
        "isActive"      BOOLEAN        NOT NULL DEFAULT true,${AUDITORIA},
        CONSTRAINT "Vendas_pkey" PRIMARY KEY ( "numero", "modelo", "serie", "codCliente" ),
        CONSTRAINT "Vendas_documento_key" UNIQUE ( "modelo", "serie", "numero" ),
        CONSTRAINT "Vendas_codCliente_fkey" FOREIGN KEY ( "codCliente" )
            REFERENCES "Clientes" ( "codCliente" ) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT "Vendas_codTransp_fkey" FOREIGN KEY ( "codTransp" )
            REFERENCES "Transportadoras" ( "codTransp" ) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT "Vendas_codCondDePag_fkey" FOREIGN KEY ( "codCondDePag" )
            REFERENCES "CondicaoDePagamento" ( "codCondDePag" ) ON UPDATE CASCADE ON DELETE RESTRICT
    );

    CREATE INDEX "Vendas_codCliente_idx" ON "Vendas" ( "codCliente" );

    CREATE TABLE "VendaProduto"
    (${CHAVE},
        "codProduto"    INTEGER        NOT NULL,
        "quantidade"    INTEGER        NOT NULL,
        "valorUnitario" DECIMAL(10,2)  NOT NULL,
        "desconto"      DECIMAL(10,2)  NOT NULL DEFAULT 0,
        "unidade"       VARCHAR(4)     NOT NULL,${AUDITORIA},
        CONSTRAINT "VendaProduto_pkey"
            PRIMARY KEY ( "numero", "modelo", "serie", "codCliente", "codProduto" ),${FK_VENDA('VendaProduto')},
        CONSTRAINT "VendaProduto_codProduto_fkey" FOREIGN KEY ( "codProduto" )
            REFERENCES "Produtos" ( "codProd" ) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT "VendaProduto_quantidade_check" CHECK ( "quantidade" > 0 )
    );

    CREATE TABLE "VendaParcelas"
    (${CHAVE},
        "numParcela"    INTEGER        NOT NULL,
        "codFormaDePag" INTEGER        NOT NULL,
        "valor"         DECIMAL(10,2)  NOT NULL,
        "dtVencimento"  DATE           NOT NULL,${AUDITORIA},
        CONSTRAINT "VendaParcelas_pkey"
            PRIMARY KEY ( "numero", "modelo", "serie", "codCliente", "numParcela" ),${FK_VENDA('VendaParcelas')},
        CONSTRAINT "VendaParcelas_codFormaDePag_fkey" FOREIGN KEY ( "codFormaDePag" )
            REFERENCES "FormaDePagamento" ( "codFormaDePag" ) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT "VendaParcelas_numParcela_check" CHECK ( "numParcela" > 0 ),
        CONSTRAINT "VendaParcelas_valor_check" CHECK ( "valor" > 0 )
    );

    CREATE INDEX "VendaParcelas_codFormaDePag_idx" ON "VendaParcelas" ( "codFormaDePag" );
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE "VendaParcelas";
    DROP TABLE "VendaProduto";
    DROP TABLE "Vendas";
  `);
};
