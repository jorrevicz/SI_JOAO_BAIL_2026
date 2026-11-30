/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * A NF-e de entrada passa a ser gerada **automaticamente com o lançamento da compra** (mesma
 * transação) e deixa de ter campos informados à mão além de "Frete por conta" e
 * "Informações complementares" (preenchidos no formulário da compra):
 *
 * - `NotasFiscaisEletronicas` perde `chaveAcessoNfe` (e o índice único dela);
 * - `ProdutoNfe` perde a tributação por item: `prodCfopNfe`, `prodCsosnNfe`,
 *   `prodAliqIcmsNfe`, `prodAliqIpiNfe` (sem impostos, não há base/ICMS/IPI a calcular);
 * - as datas da nota (`dhEmiNfe`, `dhSaiNfe`) passam a ser as datas de emissão e chegada da
 *   compra — as notas existentes são alinhadas a elas;
 * - toda compra passa a ter nota: as compras sem nota recebem uma agora (itens copiados de
 *   `CompraProduto`; frete por conta "Destinatário" com transportadora, "Sem frete" sem ela;
 *   compra cancelada → nota cancelada com a mesma justificativa).
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = ( pgm ) => {
    pgm.sql ( `
        DROP INDEX "NotasFiscaisEletronicas_chaveAcessoNfe_key";

        ALTER TABLE "NotasFiscaisEletronicas"
            DROP COLUMN "chaveAcessoNfe";

        ALTER TABLE "ProdutoNfe"
            DROP COLUMN "prodCfopNfe",
            DROP COLUMN "prodCsosnNfe",
            DROP COLUMN "prodAliqIcmsNfe",
            DROP COLUMN "prodAliqIpiNfe";

        -- Datas da nota = datas da compra de origem
        UPDATE "NotasFiscaisEletronicas" nota
        SET    "dhEmiNfe" = compra."dtEmissao",
               "dhSaiNfe" = compra."dtChegada"
        FROM   "Compras" compra
        WHERE  compra."numero"  = nota."numero"
        AND    compra."modelo"  = nota."modelo"
        AND    compra."serie"   = nota."serie"
        AND    compra."codForn" = nota."codFornecedor";

        -- Compras ainda sem nota recebem a delas
        INSERT INTO "NotasFiscaisEletronicas"
        (
            "modelo", "numero", "serie", "codFornecedor",
            "dhEmiNfe", "dhSaiNfe", "fretePorConta",
            "isActive", "justificativaCancelamento", "codUser"
        )
        SELECT compra."modelo",
               compra."numero",
               compra."serie",
               compra."codForn",
               compra."dtEmissao",
               compra."dtChegada",
               CASE WHEN compra."codTransp" IS NULL THEN 'Sem frete' ELSE 'Destinatário' END,
               compra."isActive",
               compra."justificativaCancelamento",
               compra."codUser"
        FROM   "Compras" compra
        WHERE  NOT EXISTS
               (
                   SELECT 1
                   FROM   "NotasFiscaisEletronicas" nota
                   WHERE  nota."numero"        = compra."numero"
                   AND    nota."modelo"        = compra."modelo"
                   AND    nota."serie"         = compra."serie"
                   AND    nota."codFornecedor" = compra."codForn"
               );

        INSERT INTO "ProdutoNfe"
        (
            "modelo", "numero", "serie", "codFornecedor", "codProduto",
            "prodQtdNfe", "prodVlrUnNfe", "prodVlrDescNfe", "codUser"
        )
        SELECT item."modelo",
               item."numero",
               item."serie",
               item."codForn",
               item."codProduto",
               item."quantidade",
               item."valorUnitario",
               item."desconto",
               item."codUser"
        FROM   "CompraProduto" item
        WHERE  NOT EXISTS
               (
                   SELECT 1
                   FROM   "ProdutoNfe" produto
                   WHERE  produto."numero"        = item."numero"
                   AND    produto."modelo"        = item."modelo"
                   AND    produto."serie"         = item."serie"
                   AND    produto."codFornecedor" = item."codForn"
                   AND    produto."codProduto"    = item."codProduto"
               );
    ` );
};

/**
 * Volta as colunas com valores de preenchimento (CFOP 1102, CSOSN 102, alíquotas 0 e uma
 * chave de acesso de 44 dígitos montada a partir da chave da compra, sem DV válido). As notas
 * criadas no `up` para compras que não tinham nota não são removidas (não há como distingui-las).
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = ( pgm ) => {
    pgm.sql ( `
        ALTER TABLE "ProdutoNfe"
            ADD COLUMN "prodCfopNfe"     VARCHAR(4)    NOT NULL DEFAULT '1102',
            ADD COLUMN "prodCsosnNfe"    VARCHAR(10)   NOT NULL DEFAULT '102',
            ADD COLUMN "prodAliqIcmsNfe" DECIMAL(5,2)  NOT NULL DEFAULT 0,
            ADD COLUMN "prodAliqIpiNfe"  DECIMAL(5,2)  NOT NULL DEFAULT 0;

        ALTER TABLE "ProdutoNfe"
            ALTER COLUMN "prodCfopNfe"     DROP DEFAULT,
            ALTER COLUMN "prodCsosnNfe"    DROP DEFAULT,
            ALTER COLUMN "prodAliqIcmsNfe" DROP DEFAULT,
            ALTER COLUMN "prodAliqIpiNfe"  DROP DEFAULT;

        ALTER TABLE "NotasFiscaisEletronicas"
            ADD COLUMN "chaveAcessoNfe" CHAR(44);

        UPDATE "NotasFiscaisEletronicas"
        SET    "chaveAcessoNfe" = LPAD
               (
                   "modelo" || LPAD ( "serie", 3, '0' ) || "numero" || LPAD ( "codFornecedor"::text, 9, '0' ),
                   44,
                   '0'
               );

        ALTER TABLE "NotasFiscaisEletronicas"
            ALTER COLUMN "chaveAcessoNfe" SET NOT NULL;

        CREATE UNIQUE INDEX "NotasFiscaisEletronicas_chaveAcessoNfe_key"
            ON "NotasFiscaisEletronicas" ( "chaveAcessoNfe" );
    ` );
};
