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
 * T-152: NF-e de saída em tabelas próprias (a de entrada fica em "NFeEntradas"), com as
 * chaves da venda como chave primária — no máximo uma nota por venda.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE "NFeSaidas"
    (${CHAVE},
        "dhEmiNfe"      DATE           NOT NULL,
        "dhSaiNfe"      DATE,
        "fretePorConta" VARCHAR(20)    NOT NULL,
        "infoCompl"     VARCHAR(2000),
        "justificativaCancelamento" VARCHAR(255),
        "isActive"      BOOLEAN        NOT NULL DEFAULT true,${AUDITORIA},
        CONSTRAINT "NFeSaidas_pkey" PRIMARY KEY ( "modelo", "numero", "serie", "codCliente" ),
        CONSTRAINT "NFeSaidas_documento_key" UNIQUE ( "modelo", "serie", "numero" ),
        CONSTRAINT "NFeSaidas_venda_fkey"
            FOREIGN KEY ( "numero", "modelo", "serie", "codCliente" )
            REFERENCES "Vendas" ( "numero", "modelo", "serie", "codCliente" )
            ON UPDATE CASCADE ON DELETE RESTRICT
    );

    CREATE TABLE "ProdutoNfeSaidas"
    (${CHAVE},
        "codProduto"     INTEGER        NOT NULL,
        "prodQtdNfe"     DECIMAL(10,3)  NOT NULL,
        "prodVlrUnNfe"   DECIMAL(10,2)  NOT NULL,
        "prodVlrDescNfe" DECIMAL(10,2)  NOT NULL,${AUDITORIA},
        CONSTRAINT "ProdutoNfeSaidas_pkey"
            PRIMARY KEY ( "modelo", "numero", "serie", "codCliente", "codProduto" ),
        CONSTRAINT "ProdutoNfeSaidas_nota_fkey"
            FOREIGN KEY ( "modelo", "numero", "serie", "codCliente" )
            REFERENCES "NFeSaidas" ( "modelo", "numero", "serie", "codCliente" )
            ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT "ProdutoNfeSaidas_codProduto_fkey" FOREIGN KEY ( "codProduto" )
            REFERENCES "Produtos" ( "codProd" ) ON UPDATE CASCADE ON DELETE RESTRICT
    );
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE "ProdutoNfeSaidas";
    DROP TABLE "NFeSaidas";
  `);
};
