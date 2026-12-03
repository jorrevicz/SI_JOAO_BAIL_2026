import { describe, it, expect } from 'vitest';
import { CalcularCompra, CalcularEntradaEstoque, CalcularEstornoEstoque, CalcularParcelasCompra, DecomporParcelasPrice } from '../../modules/compras/compras.calculo';

describe ( 'CalcularCompra', () =>
{
    it ( 'calcula total dos produtos, rateio por item, custo unitário final e vlrTotal (RN011–RN012, RN016)', () =>
    {
        const resultado = CalcularCompra
        ({
            frete:    '60.00',
            seguro:   '20.00',
            despesas: '20.00',
            itens:
            [
                { codProduto: 1, quantidade: 5,  valorUnitario: '380.00', desconto: '0.00'   },
                { codProduto: 2, quantidade: 10, valorUnitario: '210.00', desconto: '100.00' },
            ],
        });

        // ( 380 − 0 ) × 5 + ( 210 − 100 ) × 10 = 1900 + 1100
        expect ( resultado.totalProdutos ).toBe ( '3000.00' );
        expect ( resultado.totalDescontos ).toBe ( '100.00' );
        expect ( resultado.totalQuantidade ).toBe ( 15 );
        expect ( resultado.totalValorUnitario ).toBe ( '590.00' );
        // frete, seguro e despesas não entram no totalProdutos, só no vlrTotal (3000 + 60 + 20 + 20)
        expect ( resultado.vlrTotal ).toBe ( '3100.00' );
        expect ( resultado.itens ).toEqual
        ([
            {
                codProduto: 1, quantidade: 5, valorUnitario: '380.00', desconto: '0.00', valorLiquido: '1900.00',
                // rateio = 1900 ÷ 3000 × 100,00 de despesas = 63,33; custo = ( 1900 + 63,33 ) ÷ 5
                percentualRateio: '63.33', valorRateio: '63.33', custoMedioProduto: '392.666000',
            },
            {
                codProduto: 2, quantidade: 10, valorUnitario: '210.00', desconto: '100.00', valorLiquido: '1100.00',
                // o centavo que sobra vai para o maior resto: 1100 ÷ 3000 × 100,00 = 36,67
                percentualRateio: '36.67', valorRateio: '36.67', custoMedioProduto: '113.667000',
            },
        ]);
    });

    it ( 'o percentual é só a fatia do produto arredondada; o valor do rateio soma exatamente as despesas', () =>
    {
        const resultado = CalcularCompra
        ({
            frete:    '0.10',
            seguro:   '0.00',
            despesas: '0.00',
            itens:
            [
                { codProduto: 1, quantidade: 1, valorUnitario: '1.00', desconto: '0.00' },
                { codProduto: 2, quantidade: 1, valorUnitario: '1.00', desconto: '0.00' },
                { codProduto: 3, quantidade: 1, valorUnitario: '1.00', desconto: '0.00' },
            ],
        });

        const somaRateio      = resultado.itens.reduce ( ( soma, item ) => soma + Number ( item.valorRateio ), 0 );

        // percentual = 1 ÷ 3 × 100 arredondado em 2 casas, sem redistribuir o resíduo (soma 99,99)
        expect ( resultado.itens.map ( ( item ) => item.percentualRateio ) ).toEqual ( [ '33.33', '33.33', '33.33' ] );
        // o rateio soma exatamente as despesas (frete 0,10)
        expect ( somaRateio.toFixed ( 2 ) ).toBe ( '0.10' );
        expect ( resultado.itens.map ( ( item ) => item.valorRateio ) ).toEqual ( [ '0.04', '0.03', '0.03' ] );
        expect ( resultado.vlrTotal ).toBe ( '3.10' );
    });

    it ( 'o custo do item é o valor do produto mais o rateio, dividido pela quantidade', () =>
    {
        const resultado = CalcularCompra
        ({
            frete:    '3.00',
            seguro:   '0.00',
            despesas: '0.00',
            itens:    [ { codProduto: 1, quantidade: 3, valorUnitario: '10.00', desconto: '1.00' } ],
        });

        // ( 10,00 − 1,00 ) × 3 = 27,00 + rateio 3,00 = 30,00 ÷ 3 = 10,00
        expect ( resultado.itens[ 0 ] ).toMatchObject
        ({
            valorLiquido:      '27.00',
            percentualRateio:  '100.00',
            valorRateio:       '3.00',
            custoMedioProduto: '10.000000',
        });
        expect ( resultado.totalProdutos ).toBe ( '27.00' );
        expect ( resultado.vlrTotal ).toBe ( '30.00' );
    });
});

describe ( 'CalcularCompra — precisão do custo unitário', () =>
{
    it ( 'devolve o custo unitário do item com 6 casas decimais, arredondando só no final', () =>
    {
        const resultado = CalcularCompra
        ({
            frete:    '1.00',
            seguro:   '0.00',
            despesas: '0.00',
            itens:    [ { codProduto: 1, quantidade: 3, valorUnitario: '10.00', desconto: '0.00' } ],
        });

        // ( 30,00 + 1,00 ) ÷ 3 = 10,333333…
        expect ( resultado.itens[ 0 ].custoMedioProduto ).toBe ( '10.333333' );
    });
});

describe ( 'CalcularEntradaEstoque (lançamento — RN013)', () =>
{
    it ( 'soma a quantidade e recalcula a média ponderada partindo do custo inicial enquanto o custo médio é 0', () =>
    {
        // (10 × 100 + 10 × 120) / 20 = 110
        expect
        (
            CalcularEntradaEstoque ( { estoque: 10, custoMedioProd: '0.00', custoProd: '100.00' }, 10, '120.00' )
        ).toEqual ( { estoque: 20, custoMedioProd: '110.000000', custoProd: '120.000000' } );
    });

    it ( 'usa o custo médio atual como base quando já houve compra lançada', () =>
    {
        // (20 × 110 + 20 × 140) / 40 = 125
        expect
        (
            CalcularEntradaEstoque ( { estoque: 20, custoMedioProd: '110.00', custoProd: '120.00' }, 20, '140.00' )
        ).toEqual ( { estoque: 40, custoMedioProd: '125.000000', custoProd: '140.000000' } );
    });

    it ( 'arredonda a média para 6 casas decimais, só no resultado final', () =>
    {
        // (1 × 10 + 2 × 10,01) / 3 = 10,006666… → 10,006667
        expect
        (
            CalcularEntradaEstoque ( { estoque: 1, custoMedioProd: '10.00', custoProd: '10.00' }, 2, '10.01' ).custoMedioProd
        ).toBe ( '10.006667' );
    });

    it ( 'mantém as 6 casas do custo unitário da compra e da base na média ponderada', () =>
    {
        // (3 × 1,234567 + 7 × 2,345679) / 10 = 2,0123454 → 2,012345
        expect
        (
            CalcularEntradaEstoque ( { estoque: 3, custoMedioProd: '1.234567', custoProd: '1.000000' }, 7, '2.345679' )
        ).toEqual ( { estoque: 10, custoMedioProd: '2.012345', custoProd: '2.345679' } );
    });

    it ( 'trata estoque e custo inicial não informados (null) como 0', () =>
    {
        // (0 × 0 + 5 × 30) / 5 = 30
        expect
        (
            CalcularEntradaEstoque ( { estoque: null, custoMedioProd: '0.000000', custoProd: null }, 5, '30.00' )
        ).toEqual ( { estoque: 5, custoMedioProd: '30.000000', custoProd: '30.000000' } );
    });
});

describe ( 'CalcularEstornoEstoque (cancelamento — RN014)', () =>
{
    it ( 'retira a quantidade e remove a entrada da média; custoProd não é revertido', () =>
    {
        // (20 × 110 − 10 × 120) / 10 = 100
        expect
        (
            CalcularEstornoEstoque ( { estoque: 20, custoMedioProd: '110.000000', custoProd: '120.000000' }, 10, '120.000000' )
        ).toEqual ( { estoque: 10, custoMedioProd: '100.000000', custoProd: '120.000000' } );
    });

    it ( 'zera o custo médio quando o estoque é zerado', () =>
    {
        expect
        (
            CalcularEstornoEstoque ( { estoque: 10, custoMedioProd: '100.000000', custoProd: '120.000000' }, 10, '100.000000' )
        ).toEqual ( { estoque: 0, custoMedioProd: '0.000000', custoProd: '120.000000' } );
    });

    it ( 'devolve null quando o estoque atual é menor que a quantidade a estornar', () =>
    {
        expect
        (
            CalcularEstornoEstoque ( { estoque: 3, custoMedioProd: '10.00', custoProd: '10.00' }, 5, '10.00' )
        ).toBeNull();
    });

    it ( 'trata estoque não informado (null) como 0 ao estornar', () =>
    {
        expect
        (
            CalcularEstornoEstoque ( { estoque: null, custoMedioProd: '0.000000', custoProd: null }, 1, '10.00' )
        ).toBeNull();
    });

    it ( 'nunca devolve custo médio negativo', () =>
    {
        expect
        (
            CalcularEstornoEstoque ( { estoque: 2, custoMedioProd: '10.00', custoProd: '10.00' }, 1, '50.00' )?.custoMedioProd
        ).toBe ( '0.000000' );
    });
});

describe ( 'CalcularParcelasCompra (RN022)', () =>
{
    const EMISSAO = '2026-09-20';

    it ( 'gera uma parcela por linha da condição, com valor = total × percentual e vencimento = emissão + dias', () =>
    {
        const parcelas = CalcularParcelasCompra
        (
            '1000.00',
            [
                { numParcela: 1, codFormaDePag: 2, percentual: 30, numDias: 1  },
                { numParcela: 2, codFormaDePag: 2, percentual: 70, numDias: 30 },
            ],
            EMISSAO
        );

        expect ( parcelas ).toEqual
        ([
            { numParcela: 1, codFormaDePag: 2, valor: '300.00', dtVencimento: '2026-09-21' },
            { numParcela: 2, codFormaDePag: 2, valor: '700.00', dtVencimento: '2026-10-20' },
        ]);
    });

    const TRES_PARCELAS =
    [
        { numParcela: 1, codFormaDePag: 1, percentual: 33.33, numDias: 30 },
        { numParcela: 2, codFormaDePag: 1, percentual: 33.33, numDias: 60 },
        { numParcela: 3, codFormaDePag: 1, percentual: 33.34, numDias: 90 },
    ];

    function SomaEmCentavos ( parcelas: { valor: string }[] ): number
    {
        return parcelas.reduce ( ( acumulado, parcela ) => acumulado + Math.round ( Number ( parcela.valor ) * 100 ), 0 );
    }

    it ( 'parcelas de mesmo percentual saem com o mesmo valor (33,33/33,33/33,34 de 123,45)', () =>
    {
        const parcelas = CalcularParcelasCompra ( '123.45', TRES_PARCELAS, EMISSAO );

        // 12345 × 33,33% = 4114,5885 → 41,15 nas duas primeiras; a última fecha o total
        expect ( parcelas.map ( ( parcela ) => parcela.valor ) ).toEqual ( [ '41.15', '41.15', '41.15' ] );
    });

    it ( 'a diferença de centavos fica na última parcela (33,33/33,33/33,34 de 1,01)', () =>
    {
        const parcelas = CalcularParcelasCompra ( '1.01', TRES_PARCELAS, EMISSAO );

        expect ( parcelas.map ( ( parcela ) => parcela.valor ) ).toEqual ( [ '0.34', '0.34', '0.33' ] );
        expect ( SomaEmCentavos ( parcelas ) ).toBe ( 101 );
    });

    it ( 'para qualquer total, percentuais iguais (fora a última) dão valores iguais e a soma fecha', () =>
    {
        const condicaoQuatroIguais =
        [
            { numParcela: 1, codFormaDePag: 1, percentual: 25, numDias: 30  },
            { numParcela: 2, codFormaDePag: 1, percentual: 25, numDias: 60  },
            { numParcela: 3, codFormaDePag: 1, percentual: 25, numDias: 90  },
            { numParcela: 4, codFormaDePag: 1, percentual: 25, numDias: 120 },
        ];

        for ( let totalCentavos = 1; totalCentavos <= 20000; totalCentavos += 7 )
        {
            const vlrTotal = ( totalCentavos / 100 ).toFixed ( 2 );

            for ( const condicao of [ TRES_PARCELAS, condicaoQuatroIguais ] )
            {
                const parcelas = CalcularParcelasCompra ( vlrTotal, condicao, EMISSAO );
                const valoresAntesDaUltima = parcelas.slice ( 0, -1 ).map ( ( parcela ) => parcela.valor );

                expect ( new Set ( valoresAntesDaUltima ).size ).toBe ( 1 );
                expect ( SomaEmCentavos ( parcelas ) ).toBe ( totalCentavos );
            }
        }
    });

    it ( 'a diferença de centavos fica na última parcela e a soma fecha no total', () =>
    {
        const parcelas = CalcularParcelasCompra
        (
            '100.00',
            [
                { numParcela: 1, codFormaDePag: 1, percentual: 33.33, numDias: 30 },
                { numParcela: 2, codFormaDePag: 1, percentual: 33.33, numDias: 60 },
                { numParcela: 3, codFormaDePag: 1, percentual: 33.34, numDias: 90 },
            ],
            EMISSAO
        );

        const soma = parcelas.reduce ( ( acumulado, parcela ) => acumulado + Math.round ( Number ( parcela.valor ) * 100 ), 0 );

        expect ( soma ).toBe ( 10000 );
        expect ( parcelas.map ( ( parcela ) => parcela.valor ) ).toEqual ( [ '33.33', '33.33', '33.34' ] );
    });

    it ( 'ordena as parcelas pelo número', () =>
    {
        const parcelas = CalcularParcelasCompra
        (
            '10.00',
            [
                { numParcela: 2, codFormaDePag: 1, percentual: 50, numDias: 60 },
                { numParcela: 1, codFormaDePag: 1, percentual: 50, numDias: 30 },
            ],
            EMISSAO
        );

        expect ( parcelas.map ( ( parcela ) => parcela.numParcela ) ).toEqual ( [ 1, 2 ] );
    });
});

// Soma em centavos de uma lista de strings decimais.
const CentavosDe = ( valores: string[] ) => valores.reduce ( ( soma, valor ) => soma + Math.round ( Number ( valor ) * 100 ), 0 );

describe ( 'CalcularParcelasCompra — juros da condição (Tabela Price ponderada)', () =>
{
    const EMISSAO = '2026-09-20';

    const Condicao = ( percentuais: number[] ) => percentuais.map ( ( percentual, indice ) =>
    (
        { numParcela: indice + 1, codFormaDePag: 1, percentual, numDias: 30 * ( indice + 1 ) }
    ) );

    const Valores = ( vlrTotal: string, percentuais: number[], juro: string ) =>
        CalcularParcelasCompra ( vlrTotal, Condicao ( percentuais ), EMISSAO, juro ).map ( ( parcela ) => parcela.valor );

    // Valor presente do fluxo à taxa por parcela: precisa devolver o total à vista (TIR = juro).
    const ValorPresente = ( valores: string[], juro: number ) =>
        valores.reduce ( ( soma, valor, indice ) => soma + Number ( valor ) / ( 1 + juro / 100 ) ** ( indice + 1 ), 0 );

    it ( 'arredondamento: a última fecha o total a prazo (1.000,00 em 4×25% a 2% → 262,62 × 3 + 262,64)', () =>
    {
        const valores = Valores ( '1000.00', [ 25, 25, 25, 25 ], '2.00' );

        expect ( valores ).toEqual ( [ '262.62', '262.62', '262.62', '262.64' ] );
        expect ( CentavosDe ( valores ) ).toBe ( 105050 );
    });

    it ( 'percentuais diferentes (30/70): o valor presente à taxa da condição volta ao total à vista', () =>
    {
        const valores = Valores ( '1000.00', [ 30, 70 ], '3.00' );

        expect ( Math.abs ( ValorPresente ( valores, 3 ) - 1000 ) ).toBeLessThan ( 0.02 );
        expect ( CentavosDe ( valores ) ).toBeGreaterThan ( 100000 );
    });

    it ( 'mesmo percentual continua com o mesmo valor quando há juro (33,33/33,33/33,34)', () =>
    {
        const valores = Valores ( '1000.00', [ 33.33, 33.33, 33.34 ], '1.50' );

        expect ( valores[ 0 ] ).toBe ( valores[ 1 ] );
        expect ( Math.abs ( ValorPresente ( valores, 1.5 ) - 1000 ) ).toBeLessThan ( 0.02 );
    });

    it ( 'juro 0.00 dá o mesmo resultado do cálculo sem juro', () =>
    {
        expect ( Valores ( '1.01', [ 33.33, 33.33, 33.34 ], '0.00' ) ).toEqual ( [ '0.34', '0.34', '0.33' ] );
    });
});

describe ( 'DecomporParcelasPrice (amortização + juro de cada parcela)', () =>
{
    it ( 'Price clássica: juros decrescentes, Σ amortização = total à vista e Σ juro = juros', () =>
    {
        const valores = [ '262.62', '262.62', '262.62', '262.64' ];
        const partes  = DecomporParcelasPrice ( '1000.00', '2.00', valores );

        expect ( partes[ 0 ] ).toEqual ( { amortizacao: '242.62', juro: '20.00' } );
        expect ( CentavosDe ( partes.map ( ( parte ) => parte.amortizacao ) ) ).toBe ( 100000 );
        expect ( CentavosDe ( partes.map ( ( parte ) => parte.juro ) ) ).toBe ( 5050 );

        const juros = partes.map ( ( parte ) => Number ( parte.juro ) );

        expect ( juros ).toEqual ( [ ...juros ].sort ( ( primeiro, segundo ) => segundo - primeiro ) );

        partes.forEach ( ( parte, indice ) =>
            expect ( CentavosDe ( [ parte.amortizacao, parte.juro ] ) ).toBe ( CentavosDe ( [ valores[ indice ] ] ) ) );
    });

    it ( 'sem juro, a amortização é a própria parcela', () =>
    {
        expect ( DecomporParcelasPrice ( '100.00', '0.00', [ '40.00', '60.00' ] ) ).toEqual
        ([
            { amortizacao: '40.00', juro: '0.00' },
            { amortizacao: '60.00', juro: '0.00' },
        ]);
    });

    it ( 'parcela inicial menor que o juro do período (1%/99%): não amortiza e o juro restante é capitalizado', () =>
    {
        const valores = CalcularParcelasCompra
        (
            '1000.00',
            [
                { numParcela: 1, codFormaDePag: 1, percentual: 1,  numDias: 30 },
                { numParcela: 2, codFormaDePag: 1, percentual: 99, numDias: 60 },
            ],
            '2026-09-20',
            '5.00'
        ).map ( ( parcela ) => parcela.valor );

        const [ primeira, segunda ] = DecomporParcelasPrice ( '1000.00', '5.00', valores );

        expect ( primeira ).toEqual ( { amortizacao: '0.00', juro: valores[ 0 ] } );
        expect ( segunda.amortizacao ).toBe ( '1000.00' );
        expect ( Number ( segunda.juro ) ).toBeGreaterThan ( 50 );
    });

    it ( 'nunca gera valor negativo nem perde o total, mesmo com parcelas ajustadas à mão', () =>
    {
        // Σ = 1.050,00 nos dois casos, concentrada no início ou no fim.
        for ( const valores of [ [ '1049.00', '0.50', '0.50' ], [ '0.01', '0.01', '1049.98' ] ] )
        {
            const partes = DecomporParcelasPrice ( '1000.00', '2.00', valores );

            for ( const parte of partes )
            {
                expect ( Number ( parte.amortizacao ) ).toBeGreaterThanOrEqual ( 0 );
                expect ( Number ( parte.juro ) ).toBeGreaterThanOrEqual ( 0 );
            }

            expect ( CentavosDe ( partes.map ( ( parte ) => parte.amortizacao ) ) ).toBe ( 100000 );
            expect ( CentavosDe ( partes.map ( ( parte ) => parte.juro ) ) ).toBe ( 5000 );
        }
    });
});
