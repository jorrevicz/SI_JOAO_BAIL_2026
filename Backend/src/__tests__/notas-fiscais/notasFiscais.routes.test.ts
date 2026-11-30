import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../app';
import sql from '../../lib/db';
import { criarCompraDeTeste, type CompraDeTeste } from '../helpers/fixtures';

const BASE = '/api/notas-fiscais';

describe ( 'Notas fiscais routes', () =>
{
    // Compra gravada direto pela fixture (sem passar pelo lançamento, logo sem nota); dá
    // também o fornecedor, o produto, a condição e a forma de pagamento das compras lançadas
    // pela API nos testes abaixo.
    let base: CompraDeTeste;

    // As rotas usam o cliente `sql` da aplicação, fora de qualquer transação de teste —
    // por isso os dados são criados numa transação comitada e removidos no afterAll.
    beforeAll ( async () =>
    {
        base = await sql.begin ( ( transaction ) =>
            criarCompraDeTeste ( transaction, { numero: '060000001' } )
        ) as unknown as CompraDeTeste;
    });

    afterAll ( async () =>
    {
        const [ fornecedor ] = await sql < { codCidade: number }[] >`
            SELECT "codCidade" FROM "Fornecedores" WHERE "codForn" = ${ base.codForn }
        `;
        const [ cidade ] = await sql < { codEstado: number }[] >`
            SELECT "codEstado" FROM "Cidades" WHERE "codCidade" = ${ fornecedor.codCidade }
        `;
        const [ estado ] = await sql < { codPais: number }[] >`
            SELECT "codPais" FROM "Estados" WHERE "codEstado" = ${ cidade.codEstado }
        `;

        await sql`DELETE FROM "ProdutoNfe"              WHERE "codFornecedor" = ${ base.codForn }`;
        await sql`DELETE FROM "NotasFiscaisEletronicas" WHERE "codFornecedor" = ${ base.codForn }`;
        await sql`DELETE FROM "ContasAPagar"            WHERE "codFornecedor" = ${ base.codForn }`;
        await sql`DELETE FROM "CompraParcelas" WHERE "codForn" = ${ base.codForn }`;
        await sql`DELETE FROM "CompraProduto"  WHERE "codForn" = ${ base.codForn }`;
        await sql`DELETE FROM "Compras"        WHERE "codForn" = ${ base.codForn }`;
        await sql`DELETE FROM "FormaDePagamento"    WHERE "codFormaDePag" = ${ base.codFormaDePag }`;
        await sql`DELETE FROM "Produtos"            WHERE "codProd"      = ${ base.codProduto }`;
        await sql`DELETE FROM "Fornecedores"        WHERE "codForn"      = ${ base.codForn }`;
        await sql`DELETE FROM "CondicaoDePagamento" WHERE "codCondDePag" = ${ base.codCondDePag }`;
        await sql`DELETE FROM "Cidades"             WHERE "codCidade"    = ${ fornecedor.codCidade }`;
        await sql`DELETE FROM "Estados"             WHERE "codEstado"    = ${ cidade.codEstado }`;
        await sql`DELETE FROM "Paises"              WHERE "codPais"      = ${ estado.codPais }`;

        await sql.end();
    });

    const UM_DIA = 24 * 60 * 60 * 1000;

    // Dia do calendário local (hoje + N dias) em "AAAA-MM-DD" — o formato das datas da API.
    function Dia ( dias: number )
    {
        const data = new Date ( Date.now() + dias * UM_DIA );
        const doisDigitos = ( numero: number ) => String ( numero ).padStart ( 2, '0' );

        return `${ data.getFullYear() }-${ doisDigitos ( data.getMonth() + 1 ) }-${ doisDigitos ( data.getDate() ) }`;
    }

    // Compra lançada pela API: 3 × 50,00 + 6,00 de frete = 156,00 numa parcela única.
    function NovaCompra ( numero: string, sobrescrever: Record < string, unknown > = {} )
    {
        return {
            numero,
            modelo:        '55',
            serie:         '01',
            codForn:       base.codForn,
            codCondDePag:  base.codCondDePag,
            dtEmissao:     Dia ( -2 ),
            dtChegada:     Dia ( -1 ),
            frete:         '6.00',
            seguro:        '0.00',
            despesas:      '0.00',
            fretePorConta: 'Destinatário',
            infoCompl:     'Entregar no balcão',
            itens:         [ { codProduto: base.codProduto, quantidade: 3, valorUnitario: '50.00', desconto: '0.00', unidade: 'CX' } ],
            parcelas:      [ { numParcela: 1, codFormaDePag: base.codFormaDePag, valor: '156.00', dtVencimento: Dia ( 10 ) } ],
            ...sobrescrever,
        };
    }

    // A nota é identificada pelas mesmas chaves da compra (mesmo segmento de rota).
    function Rota ( numero: string )
    {
        return `${ numero }/55/01/${ base.codForn }`;
    }

    it ( 'GET /:numero/:modelo/:serie/:codFornecedor retorna 404 para compra sem nota', async () =>
    {
        const res = await request ( app ).get ( `${ BASE }/${ Rota ( base.numero ) }` );

        expect ( res.status ).toBe ( 404 );
        expect ( res.body ).toEqual ( { mensagem: 'Nota fiscal não encontrada.' } );
    });

    it ( 'POST /api/compras sem o frete por conta retorna 400 no campo fretePorConta', async () =>
    {
        const res = await request ( app ).post ( '/api/compras' ).send ( NovaCompra ( '060000010', { fretePorConta: undefined } ) );

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros ).toHaveProperty ( 'fretePorConta' );
    });

    it ( 'lançar a compra gera a nota: datas da compra, campos do formulário, itens copiados e sem impostos', async () =>
    {
        const lancada = await request ( app ).post ( '/api/compras' ).send ( NovaCompra ( '060000002' ) );
        expect ( lancada.status ).toBe ( 201 );

        const res = await request ( app ).get ( `${ BASE }/${ Rota ( '060000002' ) }` );

        expect ( res.status ).toBe ( 200 );
        expect ( res.body ).toMatchObject
        ({
            numero:            '060000002',
            modelo:            '55',
            serie:             '01',
            codFornecedor:     base.codForn,
            fornecedor:        'FORNECEDOR DE TESTE',
            dhEmiNfe:          Dia ( -2 ),
            dhSaiNfe:          Dia ( -1 ),
            fretePorConta:     'Destinatário',
            infoCompl:         'Entregar no balcão',
            condicaoPagamento: 'CONDIÇÃO DE TESTE',
            totalProdutos:     '150.00',
            vlrTotalNota:      '156.00',
            isActive:          true,
        });
        expect ( res.body ).not.toHaveProperty ( 'chaveAcessoNfe' );
        expect ( res.body ).not.toHaveProperty ( 'totalIcms' );
        expect ( res.body.itens ).toEqual
        ([
            {
                codProduto:    base.codProduto,
                produto:       'PRODUTO COMPRA 060000001',
                undProduto:    'UN',
                quantidade:    3,
                valorUnitario: '50.00',
                desconto:      '0.00',
                valorProduto:  '150.00',
            },
        ]);
        // Consulta da compra lançada: as parcelas vêm junto com a nota.
        expect ( res.body.parcelas ).toHaveLength ( 1 );
        expect ( res.body.parcelas[ 0 ] ).toMatchObject ( { numParcela: 1, valor: '156.00' } );
    });

    it ( 'a listagem de compras expõe a nota como Gerada e GET / lista a nota com o total', async () =>
    {
        const compras = await request ( app ).get ( '/api/compras' ).query ( { codForn: base.codForn } );
        const lancada = compras.body.find ( ( compra: { numero: string } ) => compra.numero === '060000002' );

        expect ( lancada.situacaoNotaFiscal ).toBe ( 'Gerada' );

        const lista = await request ( app ).get ( BASE ).query ( { codFornecedor: base.codForn } );

        expect ( lista.status ).toBe ( 200 );
        expect ( lista.body ).toHaveLength ( 1 );
        expect ( lista.body[ 0 ] ).toMatchObject ( { numero: '060000002', vlrTotalNota: '156.00' } );
    });

    it ( 'a compra é consultada só pela nota: não há consulta direta da compra', async () =>
    {
        const res = await request ( app ).get ( `/api/compras/${ Rota ( '060000002' ) }` );

        expect ( res.status ).toBe ( 404 );
    });

    it ( 'a nota não tem geração, prévia de impostos nem cancelamento avulsos', async () =>
    {
        expect ( ( await request ( app ).post ( BASE ).send ( {} ) ).status ).toBe ( 404 );
        expect ( ( await request ( app ).post ( `${ BASE }/calculo` ).send ( {} ) ).status ).toBe ( 404 );
        expect
        (
            ( await request ( app ).patch ( `${ BASE }/${ Rota ( '060000002' ) }/cancelar` ).send ( { justificativaCancelamento: 'x' } ) ).status
        ).toBe ( 404 );
    });

    it ( 'cancelar a compra cancela a nota junto, com a mesma justificativa', async () =>
    {
        const res = await request ( app )
            .patch ( `/api/compras/${ Rota ( '060000002' ) }/cancelar` )
            .send ( { justificativaCancelamento: 'Mercadoria devolvida' } );

        expect ( res.body.mensagem ).toBeUndefined();
        expect ( res.status ).toBe ( 200 );
        expect ( res.body ).toMatchObject ( { isActive: false, situacaoNotaFiscal: 'Cancelada' } );

        const nota = await request ( app ).get ( `${ BASE }/${ Rota ( '060000002' ) }` );

        expect ( nota.status ).toBe ( 200 );
        expect ( nota.body ).toMatchObject ( { isActive: false, justificativaCancelamento: 'Mercadoria devolvida' } );
    });
});
