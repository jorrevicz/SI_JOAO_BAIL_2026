// Cálculo da NF-e de entrada — o Backend é a fonte de verdade dos totais (o Frontend só os
// exibe). A nota não tem impostos: valor de cada item e totais saem da quantidade, do valor
// unitário e do desconto copiados da compra, e nenhum deles é coluna do banco (3FN). Mesma
// aritmética em centavos inteiros de `compras.calculo.ts`.
import { ParaCentavos, DeCentavos } from '../compras/compras.calculo';

export interface ItemNotaFiscalEntrada
{
    codProduto:    number;
    quantidade:    number;
    valorUnitario: string;
    desconto:      string;
}

export interface ItemNotaFiscalCalculado extends ItemNotaFiscalEntrada
{
    valorProduto: string;
}

// Despesas acessórias vêm da compra de origem (a NF-e é o documento fiscal dela).
export interface NotaFiscalEntrada
{
    frete:    string;
    seguro:   string;
    despesas: string;
    itens:    ItemNotaFiscalEntrada[];
}

export interface NotaFiscalCalculada
{
    totalProdutos:  string;
    totalDescontos: string;
    vlrTotalNota:   string;
    itens:          ItemNotaFiscalCalculado[];
}

/**
 * - valor do produto = quantidade × valorUnitario − desconto (o mesmo líquido da compra);
 * - total da nota = total dos produtos + frete + seguro + outras despesas (o mesmo
 *   `vlrTotal` da compra).
 */
export function CalcularNotaFiscal ( nota: NotaFiscalEntrada ): NotaFiscalCalculada
{
    let totalProdutos  = 0;
    let totalDescontos = 0;

    const itens = nota.itens.map ( ( item ) =>
    {
        const valorProduto = Math.round ( item.quantidade * ParaCentavos ( item.valorUnitario ) ) - ParaCentavos ( item.desconto );

        totalProdutos  += valorProduto;
        totalDescontos += ParaCentavos ( item.desconto );

        return { ...item, valorProduto: DeCentavos ( valorProduto ) };
    } );

    const despesas = ParaCentavos ( nota.frete ) + ParaCentavos ( nota.seguro ) + ParaCentavos ( nota.despesas );

    return {
        totalProdutos:  DeCentavos ( totalProdutos ),
        totalDescontos: DeCentavos ( totalDescontos ),
        vlrTotalNota:   DeCentavos ( totalProdutos + despesas ),
        itens,
    };
}
