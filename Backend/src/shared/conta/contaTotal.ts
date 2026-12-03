// Valor total de uma conta (a pagar ou a receber) — calculado pelo Backend a cada leitura e
// nunca persistido (3FN): é o valor da conta acrescido de juro e multa e abatido o desconto.
// A aritmética é em centavos inteiros, como em `compras.calculo.ts`.

export interface ValoresConta
{
    valor:    string;
    juro:     string;
    multa:    string;
    desconto: string;
}

function ParaCentavos ( valor: string ): number
{
    return Math.round ( Number ( valor ) * 100 );
}

function DeCentavos ( centavos: number ): string
{
    const sinal    = centavos < 0 ? '-' : '';
    const absoluto = Math.abs ( centavos );

    return `${ sinal }${ Math.trunc ( absoluto / 100 ) }.${ String ( absoluto % 100 ).padStart ( 2, '0' ) }`;
}

export function CalcularVlrTotalConta ( conta: ValoresConta ): string
{
    return DeCentavos ( ParaCentavos ( conta.valor ) + ParaCentavos ( conta.juro ) + ParaCentavos ( conta.multa ) - ParaCentavos ( conta.desconto ) );
}

// Multa e desconto da baixa de uma parcela — percentuais da condição de pagamento aplicados
// sobre o valor da parcela, conforme a data da baixa em relação ao vencimento: antes do
// vencimento → desconto; depois → multa; no próprio dia → nenhum dos dois. As datas são
// `AAAA-MM-DD` (colunas `DATE`) e comparadas como texto. O juro não entra aqui: o do
// parcelamento já está em `juro` na conta, e `valor` (base da multa/desconto) é a amortização.

export type SituacaoBaixa = 'antecipada' | 'no vencimento' | 'atrasada';

export interface DadosEncargosBaixa
{
    valor:              string;
    dtVencimento:       string;
    dtBaixa:            string;
    multaPercentual:    string;
    descontoPercentual: string;
}

export interface EncargosBaixa
{
    multa:    string;
    desconto: string;
    situacao: SituacaoBaixa;
}

// valor (centavos) × percentual (centésimos de %) ÷ 10000, com um único arredondamento
// (metade para cima) feito em inteiros.
function AplicarPercentual ( valor: string, percentual: string ): number
{
    const produto = ParaCentavos ( valor ) * ParaCentavos ( percentual );

    return Math.floor ( ( produto * 2 + 10000 ) / 20000 );
}

export function CalcularEncargosBaixa ( dados: DadosEncargosBaixa ): EncargosBaixa
{
    if ( dados.dtBaixa < dados.dtVencimento )
    {
        return { multa: '0.00', desconto: DeCentavos ( AplicarPercentual ( dados.valor, dados.descontoPercentual ) ), situacao: 'antecipada' };
    }

    if ( dados.dtBaixa > dados.dtVencimento )
    {
        return { multa: DeCentavos ( AplicarPercentual ( dados.valor, dados.multaPercentual ) ), desconto: '0.00', situacao: 'atrasada' };
    }

    return { multa: '0.00', desconto: '0.00', situacao: 'no vencimento' };
}

export function ComVlrTotal < Conta extends ValoresConta > ( conta: Conta ): Conta & { vlrTotal: string };
export function ComVlrTotal < Conta extends ValoresConta > ( conta: Conta | null ): ( Conta & { vlrTotal: string } ) | null;
export function ComVlrTotal < Conta extends ValoresConta > ( conta: Conta | null ): ( Conta & { vlrTotal: string } ) | null
{
    return conta ? { ...conta, vlrTotal: CalcularVlrTotalConta ( conta ) } : null;
}
