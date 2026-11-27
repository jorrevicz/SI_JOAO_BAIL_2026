/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * Colunas de data de negócio que passam de `TIMESTAMPTZ(3)` para `DATE` (só dia, mês e ano,
 * sem horário nem fuso): [ tabela, coluna, anulável ].
 *
 * - `Compras`: `dtEmissao`, `dtChegada`;
 * - `CompraParcelas`, `ContasAPagar`, `ContasAReceber`: `dtVencimento` (e `dtBaixa` nas contas);
 * - `NotasFiscaisEletronicas`: `dhEmiNfe`, `dhSaiNfe`.
 *
 * Auditoria (`dtCriacao`/`dtEdicao`), `Compras.dtEntrada` e os demais instantes continuam
 * `TIMESTAMPTZ`. O frontend sempre tratou essas datas como o dia em UTC (meia-noite UTC), então
 * a conversão usa `AT TIME ZONE 'UTC'` — o dia gravado não muda.
 */
const COLUNAS = [
  [ 'Compras',                 'dtEmissao'    ],
  [ 'Compras',                 'dtChegada'    ],
  [ 'CompraParcelas',          'dtVencimento' ],
  [ 'ContasAPagar',            'dtVencimento' ],
  [ 'ContasAPagar',            'dtBaixa'      ],
  [ 'ContasAReceber',          'dtVencimento' ],
  [ 'ContasAReceber',          'dtBaixa'      ],
  [ 'NotasFiscaisEletronicas', 'dhEmiNfe'     ],
  [ 'NotasFiscaisEletronicas', 'dhSaiNfe'     ],
];

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = ( pgm ) => {
  for ( const [ tabela, coluna ] of COLUNAS ) {
    pgm.sql ( `
      ALTER TABLE "${ tabela }"
        ALTER COLUMN "${ coluna }" TYPE DATE USING ( "${ coluna }" AT TIME ZONE 'UTC' )::date;
    ` );
  }
};

/**
 * Volta para `TIMESTAMPTZ(3)` à meia-noite UTC do dia gravado (o horário original não é
 * recuperável).
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = ( pgm ) => {
  for ( const [ tabela, coluna ] of COLUNAS ) {
    pgm.sql ( `
      ALTER TABLE "${ tabela }"
        ALTER COLUMN "${ coluna }" TYPE TIMESTAMPTZ(3) USING ( "${ coluna }"::timestamp AT TIME ZONE 'UTC' );
    ` );
  }
};
