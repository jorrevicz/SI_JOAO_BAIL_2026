/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * Situação da OS: a execução salva passa a ter estado próprio, "Executada" (o serviço técnico
 * está feito, ainda sem faturamento nem entrega), e a OS com todas as vendas do faturamento
 * geradas passa de "Concluída" a "Faturada" — "Concluída" se confundia com executada e com
 * entregue. O domínio é fechado só no Backend (`SITUACAO_ODS`); aqui só os dados existentes.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    UPDATE "OrdemDeServicos" SET "situacao" = 'Faturada' WHERE "situacao" = 'Concluída';
    UPDATE "OrdemDeServicos" SET "situacao" = 'Executada'
    WHERE  "situacao" = 'Em execução' AND "dtExecucao" IS NOT NULL;
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`
    UPDATE "OrdemDeServicos" SET "situacao" = 'Em execução' WHERE "situacao" = 'Executada';
    UPDATE "OrdemDeServicos" SET "situacao" = 'Concluída' WHERE "situacao" = 'Faturada';
  `);
};
