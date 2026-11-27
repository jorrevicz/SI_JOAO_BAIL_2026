const doisDigitos = ( numero: number ) => String ( numero ).padStart ( 2, '0' );

// Custos unitários (custoProd, custoMedioProd, custo do item da compra) vêm do Backend com
// 6 casas decimais. Exibe até 6, sem zeros à direita desnecessários, mas sempre com pelo
// menos 2 casas (ex.: 3200.00, 83.333333, 12.5 → 12.50).
export const formatarCusto = ( valor: string | number ) =>
{
  const [ inteiro, fracao = '' ] = Number ( valor ).toFixed ( 6 ).split ( '.' );

  return `${ inteiro }.${ fracao.replace ( /0+$/, '' ).padEnd ( 2, '0' ) }`;
};

// Padrão brasileiro dd/mm/aa (RNF14), sempre a partir dos componentes UTC do valor (nunca
// do fuso do navegador). Aceita tanto o dia puro "AAAA-MM-DD" (colunas DATE: emissão,
// chegada, vencimento, baixa — sem horário nem fuso) quanto o ISO 8601 com sufixo "Z"
// (colunas TIMESTAMPTZ, como as de auditoria).
export const formatarData = ( iso: string ) =>
{
  const data = new Date ( iso );

  return `${ doisDigitos ( data.getUTCDate() ) }/${ doisDigitos ( data.getUTCMonth() + 1 ) }/${ doisDigitos ( data.getUTCFullYear() % 100 ) }`;
};

// Mesmo padrão de formatarData, acrescido do horário (UTC) — só para colunas TIMESTAMPTZ
// (ex.: criação/edição); datas de negócio (DATE) usam formatarData.
export const formatarDataHora = ( iso: string ) =>
{
  const data = new Date ( iso );

  return `${ formatarData ( iso ) } ${ doisDigitos ( data.getUTCHours() ) }:${ doisDigitos ( data.getUTCMinutes() ) }`;
};

// Valor de <input type="date"> ("AAAA-MM-DD") a partir de uma coluna DATE (já no mesmo
// formato) ou de um ISO 8601 — pega só o dia. O valor do input é enviado à API sem conversão.
export const paraDataInput = ( iso: string | null | undefined ) =>
  iso ? iso.slice ( 0, 10 ) : '';

// Data de hoje ("AAAA-MM-DD", UTC) — limite máximo para nascimento/fundação.
export const hojeParaDataInput = () => new Date().toISOString().slice ( 0, 10 );

// Datas sem horário (compras e contas): hoje no calendário LOCAL do usuário, em "AAAA-MM-DD"
// (valor de <input type="date">). Diferente de hojeParaDataInput, que usa o dia UTC.
export const hojeLocalParaDataInput = () =>
{
  const agora = new Date();

  return `${ agora.getFullYear() }-${ doisDigitos ( agora.getMonth() + 1 ) }-${ doisDigitos ( agora.getDate() ) }`;
};