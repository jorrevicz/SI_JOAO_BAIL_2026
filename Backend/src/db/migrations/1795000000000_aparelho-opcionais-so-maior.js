/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * OS: o modelo e a garantia do aparelho passam a ser opcionais (nem sempre são conhecidos no
 * balcão), e o sistema operacional do equipamento passa de 8 para 20 caracteres — "WINDOWS 10"
 * já não cabia, e a versão (número) é parte do nome.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE "Aparelhos" ALTER COLUMN "modelo" DROP NOT NULL;
    ALTER TABLE "Aparelhos" ALTER COLUMN "garantia" DROP NOT NULL;
    ALTER TABLE "Equipamentos" ALTER COLUMN "soEq" TYPE VARCHAR(20);
  `);
};

/**
 * Volta as colunas ao estado anterior: aparelhos sem modelo/garantia recebem '—' e sistemas
 * operacionais longos são truncados em 8 caracteres.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`
    UPDATE "Aparelhos" SET "modelo" = '—' WHERE "modelo" IS NULL;
    UPDATE "Aparelhos" SET "garantia" = '—' WHERE "garantia" IS NULL;
    ALTER TABLE "Aparelhos" ALTER COLUMN "modelo" SET NOT NULL;
    ALTER TABLE "Aparelhos" ALTER COLUMN "garantia" SET NOT NULL;
    UPDATE "Equipamentos" SET "soEq" = LEFT("soEq", 8);
    ALTER TABLE "Equipamentos" ALTER COLUMN "soEq" TYPE VARCHAR(8);
  `);
};
