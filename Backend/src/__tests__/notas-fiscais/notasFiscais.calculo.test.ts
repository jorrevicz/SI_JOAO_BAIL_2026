import { describe, it, expect } from 'vitest';
import { CalcularNotaFiscal } from '../../modules/notas-fiscais/notasFiscais.calculo';

const ITENS =
[
    { codProduto: 7, quantidade: 5,  valorUnitario: '380.00', desconto: '0.00'   },
    { codProduto: 8, quantidade: 10, valorUnitario: '210.00', desconto: '100.00' },
];

describe ( 'CalcularNotaFiscal', () =>
{
    it ( 'calcula, por item, o valor do produto (quantidade × valor unitário − desconto), sem impostos', () =>
    {
        const calculo = CalcularNotaFiscal ( { frete: '0.00', seguro: '0.00', despesas: '0.00', itens: ITENS } );

        expect ( calculo.itens[ 0 ] ).toEqual ( { ...ITENS[ 0 ], valorProduto: '1900.00' } );
        expect ( calculo.itens[ 1 ] ).toEqual ( { ...ITENS[ 1 ], valorProduto: '2000.00' } );
    });

    it ( 'totaliza produtos e descontos; o total da nota soma as despesas da compra', () =>
    {
        const calculo = CalcularNotaFiscal ( { frete: '60.00', seguro: '20.00', despesas: '20.00', itens: ITENS } );

        expect ( calculo ).toMatchObject
        ({
            totalProdutos:  '3900.00',
            totalDescontos: '100.00',
            // 3900 + 60 + 20 + 20 — o mesmo vlrTotal da compra
            vlrTotalNota:   '4000.00',
        });
        expect ( calculo ).not.toHaveProperty ( 'totalIcms' );
        expect ( calculo ).not.toHaveProperty ( 'totalIpi' );
    });

    it ( 'soma em centavos inteiros (sem erro de ponto flutuante)', () =>
    {
        const calculo = CalcularNotaFiscal
        ( {
            frete:    '0.10',
            seguro:   '0.20',
            despesas: '0.00',
            itens:    [ { codProduto: 1, quantidade: 3, valorUnitario: '33.33', desconto: '0.01' } ],
        } );

        expect ( calculo ).toMatchObject ( { totalProdutos: '99.98', vlrTotalNota: '100.28' } );
    });
});
