/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

// [nome antigo, nome novo, constraints (sufixos), índices que não são de constraint]
const TABELAS = [
  [
    'NotasFiscaisEletronicas',
    'NFeEntradas',
    ['pkey', 'codFornecedor_fkey', 'compra_fkey'],
    ['codFornecedor_idx'],
  ],
  ['ProdutoNfe', 'ProdutoNfeEntradas', ['pkey', 'codProduto_fkey', 'nota_fkey'], []],
  [
    'VeiculoNfe',
    'VeiculoNfeEntradas',
    ['pkey', 'codVeiculo_fkey', 'nota_fkey'],
    ['codVeiculo_idx'],
  ],
];

function Renomear(pgm, de, para, constraints, indices) {
  pgm.sql(`ALTER TABLE "${de}" RENAME TO "${para}";`);

  for (const sufixo of constraints) {
    pgm.sql(`ALTER TABLE "${para}" RENAME CONSTRAINT "${de}_${sufixo}" TO "${para}_${sufixo}";`);
  }

  for (const sufixo of indices) {
    pgm.sql(`ALTER INDEX "${de}_${sufixo}" RENAME TO "${para}_${sufixo}";`);
  }
}

/**
 * T-150: as tabelas da NF-e passam a dizer que são de entrada (da compra). A NF-e de saída terá
 * tabelas próprias, sem supertipo. Só nomes mudam: colunas, chaves e dados ficam como estão.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  for (const [antigo, novo, constraints, indices] of TABELAS) {
    Renomear(pgm, antigo, novo, constraints, indices);
  }
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  for (const [antigo, novo, constraints, indices] of TABELAS) {
    Renomear(pgm, novo, antigo, constraints, indices);
  }
};
