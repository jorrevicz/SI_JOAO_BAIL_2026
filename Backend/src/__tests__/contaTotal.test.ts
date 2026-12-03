import { describe, it, expect } from 'vitest';
import { CalcularEncargosBaixa, CalcularVlrTotalConta, ComVlrTotal } from '../shared/conta/contaTotal';

describe ( 'CalcularVlrTotalConta', () =>
{
    it ( 'soma juro e multa ao valor e abate o desconto', () =>
    {
        expect ( CalcularVlrTotalConta ( { valor: '100.00', juro: '5.50', multa: '2.00', desconto: '10.25' } ) ).toBe ( '97.25' );
    });

    it ( 'não acumula erro de ponto flutuante', () =>
    {
        expect ( CalcularVlrTotalConta ( { valor: '0.10', juro: '0.20', multa: '0.00', desconto: '0.00' } ) ).toBe ( '0.30' );
    });

    it ( 'ComVlrTotal acrescenta o campo e devolve null para null', () =>
    {
        expect ( ComVlrTotal ( { valor: '10.00', juro: '0.00', multa: '1.00', desconto: '0.00' } ) ).toMatchObject ( { vlrTotal: '11.00' } );
        expect ( ComVlrTotal ( null ) ).toBeNull();
    });
});

describe ( 'CalcularEncargosBaixa', () =>
{
    const BASE = { valor: '200.00', dtVencimento: '2026-03-10', multaPercentual: '2.00', descontoPercentual: '5.00' };

    it ( 'aplica o desconto quando a baixa é anterior ao vencimento', () =>
    {
        expect ( CalcularEncargosBaixa ( { ...BASE, dtBaixa: '2026-03-09' } ) ).toEqual
        (
            { multa: '0.00', desconto: '10.00', situacao: 'antecipada' }
        );
    });

    it ( 'aplica a multa quando a baixa é posterior ao vencimento', () =>
    {
        expect ( CalcularEncargosBaixa ( { ...BASE, dtBaixa: '2026-03-11' } ) ).toEqual
        (
            { multa: '4.00', desconto: '0.00', situacao: 'atrasada' }
        );
    });

    it ( 'não aplica multa nem desconto no próprio dia do vencimento', () =>
    {
        expect ( CalcularEncargosBaixa ( { ...BASE, dtBaixa: '2026-03-10' } ) ).toEqual
        (
            { multa: '0.00', desconto: '0.00', situacao: 'no vencimento' }
        );
    });

    it ( 'devolve zero quando o percentual da condição é zero', () =>
    {
        expect ( CalcularEncargosBaixa ( { ...BASE, multaPercentual: '0.00', dtBaixa: '2026-04-01' } ) ).toMatchObject ( { multa: '0.00' } );
    });

    it ( 'arredonda ao centavo uma única vez', () =>
    {
        // 33,33 × 1,5% = 0,49995 → 0,50
        expect ( CalcularEncargosBaixa ( { ...BASE, valor: '33.33', multaPercentual: '1.50', dtBaixa: '2026-03-20' } ) ).toMatchObject ( { multa: '0.50' } );
        // 10,01 × 2,5% = 0,25025 → 0,25
        expect ( CalcularEncargosBaixa ( { ...BASE, valor: '10.01', descontoPercentual: '2.50', dtBaixa: '2026-03-01' } ) ).toMatchObject ( { desconto: '0.25' } );
    });
});
