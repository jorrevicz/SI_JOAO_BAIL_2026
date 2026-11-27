import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL!, {
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: true } : false,
  max: 5,
  idle_timeout: 20,
  connect_timeout: 10,
  connection: {
    statement_timeout: 30_000,
  },
  // Coluna DATE (só dia, mês e ano) trafega como texto "AAAA-MM-DD" — sem conversão para
  // `Date`, que a deslocaria pelo fuso. A chave vem depois de `date` para sobrescrever o
  // parser padrão do OID 1082.
  types: {
    dateOnly: {
      to:        1082,
      from:      [ 1082 ],
      serialize: ( valor: string ) => valor,
      parse:     ( valor: string ) => valor,
    },
  },
});

export default sql;
