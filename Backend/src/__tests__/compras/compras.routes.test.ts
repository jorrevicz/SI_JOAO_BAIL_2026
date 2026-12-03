import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../app';
import sql from '../../lib/db';
import { criarCompraDeTeste, type CompraDeTeste } from '../helpers/fixtures';

const BASE = '/api/compras';

describe ( 'Compras routes', () =>
{
    let compra: CompraDeTeste;

    // As rotas usam o cliente `sql` da aplicação, fora de qualquer transação de teste —
    // por isso a compra é criada numa transação comitada e removida no afterAll.
    beforeAll ( async () =>
    {
        compra = await sql.begin ( ( transaction ) =>
            criarCompraDeTeste ( transaction, { numero: '080000001', modelo: '55', serie: '01' } )
        ) as unknown as CompraDeTeste;
    });

    afterAll ( async () =>
    {
        const [ fornecedor ] = await sql < { codCidade: number }[] >`
            SELECT "codCidade" FROM "Fornecedores" WHERE "codForn" = ${ compra.codForn }
        `;
        const [ cidade ] = await sql < { codEstado: number }[] >`
            SELECT "codEstado" FROM "Cidades" WHERE "codCidade" = ${ fornecedor.codCidade }
        `;
        const [ estado ] = await sql < { codPais: number }[] >`
            SELECT "codPais" FROM "Estados" WHERE "codEstado" = ${ cidade.codEstado }
        `;

        // NF-e e contas a pagar geradas pelo lançamento das compras do fornecedor de teste.
        await sql`DELETE FROM "ProdutoNfe"              WHERE "codFornecedor" = ${ compra.codForn }`;
        await sql`DELETE FROM "NotasFiscaisEletronicas" WHERE "codFornecedor" = ${ compra.codForn }`;
        await sql`
            DELETE FROM "ContasAPagar"
            WHERE "codFornecedor" = ${ compra.codForn }
        `;
        await sql`
            DELETE FROM "CompraParcelas"
            WHERE ( "numero", "modelo", "serie" ) IN
                  ( SELECT "numero", "modelo", "serie" FROM "Compras" WHERE "codForn" = ${ compra.codForn } )
        `;
        await sql`
            DELETE FROM "CompraProduto"
            WHERE ( "numero", "modelo", "serie" ) IN
                  ( SELECT "numero", "modelo", "serie" FROM "Compras" WHERE "codForn" = ${ compra.codForn } )
        `;
        await sql`DELETE FROM "Compras"             WHERE "codForn"      = ${ compra.codForn }`;
        await sql`DELETE FROM "FormaDePagamento"    WHERE "codFormaDePag" = ${ compra.codFormaDePag }`;
        await sql`DELETE FROM "Produtos"            WHERE "codProd"      = ${ compra.codProduto }`;
        await sql`DELETE FROM "Fornecedores"        WHERE "codForn"      = ${ compra.codForn }`;
        await sql`DELETE FROM "CondicaoDePagamento" WHERE "codCondDePag" = ${ compra.codCondDePag }`;
        await sql`DELETE FROM "Cidades"             WHERE "codCidade"    = ${ fornecedor.codCidade }`;
        await sql`DELETE FROM "Estados"             WHERE "codEstado"    = ${ cidade.codEstado }`;
        await sql`DELETE FROM "Paises"               WHERE "codPais"                = ${ estado.codPais }`;

        await sql.end();
    });

    it ( 'GET /api/compras retorna 200 e a compra com o nome do fornecedor', async () =>
    {
        const res = await request ( app ).get ( BASE ).query ( { codForn: compra.codForn } );

        expect ( res.status ).toBe ( 200 );
        expect ( res.body ).toHaveLength ( 1 );
        expect ( res.body[ 0 ] ).toMatchObject
        ({
            numero:     '080000001',
            modelo:     '55',
            serie:      '01',
            fornecedor: 'FORNECEDOR DE TESTE',
            vlrTotal:   '210.00',
        });
    });

    // A compra lançada é consultada pela NF-e (GET /api/notas-fiscais/...): a rota de
    // consulta da compra pela chave está desativada (comentada em compras.routes.ts).
    it ( 'GET /api/compras/:numero/:modelo/:serie/:codForn não existe mais (404)', async () =>
    {
        const res = await request ( app ).get ( `${ BASE }/080000001/55/01/${ compra.codForn }` );

        expect ( res.status ).toBe ( 404 );
        expect ( res.body ).not.toHaveProperty ( 'itens' );
    });

    it ( 'GET /api/compras/validar com formato inválido retorna 400 com erros por campo', async () =>
    {
        const res = await request ( app ).get ( `${ BASE }/validar` ).query ( { numero: '1', modelo: 'ab', serie: '01', codForn: compra.codForn } );

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros ).toHaveProperty ( 'numero' );
        expect ( res.body.erros ).toHaveProperty ( 'modelo' );
    });

    it ( 'GET /api/compras/validar com documento inédito retorna 200 (RN007)', async () =>
    {
        const res = await request ( app ).get ( `${ BASE }/validar` ).query ( { numero: '080000999', modelo: '55', serie: '01', codForn: compra.codForn } );

        expect ( res.status ).toBe ( 200 );
        expect ( res.body ).toEqual ( { valido: true } );
    });

    it ( 'GET /api/compras/validar sem o fornecedor retorna 400 com erro no campo codForn', async () =>
    {
        const res = await request ( app ).get ( `${ BASE }/validar` ).query ( { numero: '080000999', modelo: '55', serie: '01' } );

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros ).toHaveProperty ( 'codForn' );
    });

    it ( 'GET /api/compras/validar com o mesmo número de outro fornecedor retorna 200 (a chave inclui o fornecedor)', async () =>
    {
        const res = await request ( app ).get ( `${ BASE }/validar` ).query
        ( {
            numero: '080000001', modelo: '55', serie: '01', codForn: compra.codForn + 1_000_000,
        } );

        expect ( res.status ).toBe ( 200 );
        expect ( res.body ).toEqual ( { valido: true } );
    });

    it ( 'GET /api/compras/validar com documento já cadastrado retorna 409 (RN007)', async () =>
    {
        const res = await request ( app ).get ( `${ BASE }/validar` ).query ( { numero: '080000001', modelo: '55', serie: '01', codForn: compra.codForn } );

        expect ( res.status ).toBe ( 409 );
        expect ( res.body ).toEqual ( { mensagem: 'Já existe um documento cadastrado com este número, modelo e série.' } );
    });

    // ------------------------------------------------------------------
    // Cadastro (já lançado) e cancelamento
    // ------------------------------------------------------------------

    const UM_DIA = 24 * 60 * 60 * 1000;

    // Dia do calendário local (hoje + N dias) em "AAAA-MM-DD" — o formato das datas da API.
    function Dia ( dias: number )
    {
        const data = new Date ( Date.now() + dias * UM_DIA );
        const doisDigitos = ( numero: number ) => String ( numero ).padStart ( 2, '0' );

        return `${ data.getFullYear() }-${ doisDigitos ( data.getMonth() + 1 ) }-${ doisDigitos ( data.getDate() ) }`;
    }

    function NovaCompra ( numero: string, sobrescrever: Record < string, unknown > = {} )
    {
        return {
            numero,
            modelo:       '55',
            serie:        '01',
            codForn:      compra.codForn,
            codCondDePag: compra.codCondDePag,
            dtEmissao:    Dia ( -2 ),
            dtChegada:    Dia ( -1 ),
            frete:        '0.00',
            seguro:       '0.00',
            despesas:     '0.00',
            // Campos da NF-e gerada com o lançamento
            fretePorConta: 'Emitente',
            itens:        [ { codProduto: compra.codProduto, quantidade: 3, valorUnitario: '50.00', desconto: '0.00', unidade: 'CX' } ],
            // RN023 — uma parcela que fecha no vlrTotal (3 × 50,00 = 150,00)
            parcelas:
            [
                {
                    numParcela:    1,
                    codFormaDePag: compra.codFormaDePag,
                    valor:         '150.00',
                    dtVencimento:  Dia ( 10 ),
                },
            ],
            ...sobrescrever,
        };
    }

    async function EstoqueDoProduto ()
    {
        const res = await request ( app ).get ( `/api/produtos/${ compra.codProduto }` );

        return { estoque: res.body.estoque, custoMedioProd: res.body.custoMedioProd };
    }

    it ( 'POST /api/compras/calculo devolve a prévia dos totais calculada pelo Backend', async () =>
    {
        const res = await request ( app )
            .post ( `${ BASE }/calculo` )
            .send
            ({
                frete: '10.00', seguro: '0.00', despesas: '0.00',
                itens: [ { codProduto: compra.codProduto, quantidade: 2, valorUnitario: '100.00', desconto: '0.00' } ],
            });

        expect ( res.status ).toBe ( 200 );
        expect ( res.body ).toMatchObject ( { totalProdutos: '200.00', vlrTotal: '210.00' } );
        expect ( res.body.itens[ 0 ] ).toMatchObject
        ({
            valorRateio: '10.00', custoMedioProduto: '105.000000', estoqueResultante: 2, precoVenda: '10.00',
        });
    });

    it ( 'POST /api/compras com payload vazio retorna 400 com erros por campo', async () =>
    {
        const res = await request ( app ).post ( BASE ).send ( {} );

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros ).toHaveProperty ( 'numero' );
        expect ( res.body.erros ).toHaveProperty ( 'codForn' );
        expect ( res.body.erros ).toHaveProperty ( 'itens' );
        expect ( res.body.erros ).toHaveProperty ( 'parcelas' );
        expect ( res.body.erros ).toHaveProperty ( 'fretePorConta' );
    });

    it ( 'POST /api/compras com chegada anterior à emissão retorna 400 (RN004)', async () =>
    {
        const res = await request ( app )
            .post ( BASE )
            .send ( NovaCompra ( '080000010', { dtChegada: Dia ( -3 ) } ) );

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros.dtChegada ).toBe ( 'A data de chegada não pode ser anterior à data de emissão.' );
    });

    it ( 'POST /api/compras com desconto igual ao valor do item retorna 400 (RN016)', async () =>
    {
        const res = await request ( app )
            .post ( BASE )
            .send
            (
                NovaCompra
                (
                    '080000010',
                    { itens: [ { codProduto: compra.codProduto, quantidade: 1, valorUnitario: '50.00', desconto: '50.00' } ] }
                )
            );

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros ).toHaveProperty ( 'itens' );
    });

    it ( 'POST /api/compras/parcelas gera as parcelas da condição sobre o total calculado (RN022)', async () =>
    {
        const [ parcelaCondicao ] = await sql < { codFormaDePag: number }[] >`
            INSERT INTO "Parcelas" ( "codCondDePag", "numParcela", "codFormaDePag", "percentual", "numDias", "codUser" )
            VALUES ( ${ compra.codCondDePag }, 99, ${ compra.codFormaDePag }, 100, 30, 1 )
            RETURNING "codFormaDePag"
        `;

        try
        {
            const emissao = '2026-09-20';

            const res = await request ( app )
                .post ( `${ BASE }/parcelas` )
                .send
                ({
                    codCondDePag: compra.codCondDePag,
                    dtEmissao:    emissao,
                    frete:        '0.00',
                    seguro:       '0.00',
                    despesas:     '0.00',
                    itens:        [ { codProduto: compra.codProduto, quantidade: 3, valorUnitario: '50.00', desconto: '0.00' } ],
                });

            expect ( res.status ).toBe ( 200 );
            expect ( res.body.vlrTotal ).toBe ( '150.00' );
            expect ( res.body.parcelas ).toContainEqual
            ({
                numParcela:    99,
                codFormaDePag: parcelaCondicao.codFormaDePag,
                valor:         '150.00',
                dtVencimento:  '2026-10-20',
            });
        }
        finally
        {
            await sql`DELETE FROM "Parcelas" WHERE "codCondDePag" = ${ compra.codCondDePag } AND "numParcela" = 99`;
        }
    });

    it ( 'POST /api/compras/parcelas com payload vazio retorna 400 com erros por campo', async () =>
    {
        const res = await request ( app ).post ( `${ BASE }/parcelas` ).send ( {} );

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros ).toHaveProperty ( 'codCondDePag' );
        expect ( res.body.erros ).toHaveProperty ( 'itens' );
    });

    it ( 'POST /api/compras com soma das parcelas diferente do total retorna 400 (RN023)', async () =>
    {
        const res = await request ( app )
            .post ( BASE )
            .send
            (
                NovaCompra
                (
                    '080000011',
                    { parcelas: [ { numParcela: 1, codFormaDePag: compra.codFormaDePag, valor: '10.00', dtVencimento: Dia ( 1 ) } ] }
                )
            );

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.mensagem ).toContain ( 'soma das parcelas' );
    });

    it ( 'POST /api/compras com vencimentos fora de ordem retorna 400 (RN023)', async () =>
    {
        const vencimento = ( dias: number ) => Dia ( dias );

        const res = await request ( app )
            .post ( BASE )
            .send
            (
                NovaCompra
                (
                    '080000012',
                    {
                        parcelas:
                        [
                            { numParcela: 1, codFormaDePag: compra.codFormaDePag, valor: '75.00', dtVencimento: vencimento ( 30 ) },
                            { numParcela: 2, codFormaDePag: compra.codFormaDePag, valor: '75.00', dtVencimento: vencimento ( 10 ) },
                        ],
                    }
                )
            );

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros ).toHaveProperty ( 'parcelas' );
    });

    it ( 'ciclo completo: cria já lançada (estoque/custo) e cancela (estorno)', async () =>
    {
        const antes = await EstoqueDoProduto();

        const criada = await request ( app ).post ( BASE ).send ( NovaCompra ( '080000002', { frete: '6.00', parcelas: [ { numParcela: 1, codFormaDePag: compra.codFormaDePag, valor: '156.00', dtVencimento: Dia ( 10 ) } ] } ) );

        expect ( criada.status ).toBe ( 201 );
        expect ( criada.body ).toMatchObject ( { numero: '080000002', vlrTotal: '156.00' } );
        expect ( criada.body ).not.toHaveProperty ( 'situacao' );
        expect ( criada.body.dtEntrada ).not.toBeNull();
        expect ( criada.body.itens[ 0 ] ).toMatchObject ( { quantidade: 3, valorRateio: '6.00', custoMedioProduto: '52.000000', unidade: 'CX' } );
        expect ( criada.body.parcelas ).toHaveLength ( 1 );
        expect ( criada.body.parcelas[ 0 ] ).toMatchObject ( { numParcela: 1, valor: '156.00' } );
        // A NF-e nasce com o lançamento.
        expect ( criada.body.situacaoNotaFiscal ).toBe ( 'Gerada' );

        // O cadastro já dá entrada no estoque e no custo médio.
        expect ( await EstoqueDoProduto() ).toEqual ( { estoque: antes.estoque + 3, custoMedioProd: '52.000000' } );

        const duplicada = await request ( app ).post ( BASE ).send ( NovaCompra ( '080000002' ) );
        expect ( duplicada.status ).toBe ( 409 );

        // Sem rascunho: não existem rotas de edição, lançamento nem exclusão.
        const id = `${ BASE }/080000002/55/01/${ compra.codForn }`;

        expect ( ( await request ( app ).put ( id ).send ( NovaCompra ( '080000002' ) ) ).status ).toBe ( 404 );
        expect ( ( await request ( app ).patch ( `${ id }/lancar` ) ).status ).toBe ( 404 );
        expect ( ( await request ( app ).delete ( id ) ).status ).toBe ( 404 );

        // Conta a pagar do mesmo documento: gerada automaticamente pelo lançamento da compra.
        const contaId = `/api/contas-pagamento/080000002/55/01/${ compra.codForn }/1`;
        const conta   = await request ( app ).get ( contaId );
        expect ( conta.status ).toBe ( 200 );
        expect ( conta.body ).toMatchObject
        ({
            numero: '080000002', modelo: '55', serie: '01', parcela: 1,
            codFornecedor: compra.codForn, codFormaDePag: compra.codFormaDePag,
            valor: '156.00', valorBaixa: '156.00', dtBaixa: null, isActive: true,
        });

        const semJustificativa = await request ( app ).patch ( `${ id }/cancelar` ).send ( {} );
        expect ( semJustificativa.status ).toBe ( 400 );
        expect ( semJustificativa.body.erros ).toHaveProperty ( 'justificativaCancelamento' );

        const cancelada = await request ( app )
            .patch ( `${ id }/cancelar` )
            .send ( { justificativaCancelamento: 'Mercadoria devolvida ao fornecedor' } );

        expect ( cancelada.status ).toBe ( 200 );
        expect ( cancelada.body.justificativaCancelamento ).toBe ( 'Mercadoria devolvida ao fornecedor' );
        expect ( cancelada.body.isActive ).toBe ( false );
        expect ( cancelada.body.situacaoNotaFiscal ).toBe ( 'Cancelada' );
        expect ( await EstoqueDoProduto() ).toEqual ( { estoque: antes.estoque, custoMedioProd: '0.000000' } );

        const contaCancelada = await request ( app ).get ( contaId );
        expect ( contaCancelada.body ).toMatchObject
        (
            { justificativaCancelamento: 'Mercadoria devolvida ao fornecedor', isActive: false }
        );

        const recancelada = await request ( app )
            .patch ( `${ id }/cancelar` )
            .send ( { justificativaCancelamento: 'De novo' } );
        expect ( recancelada.status ).toBe ( 409 );
    });

    it ( 'condição com juro: a soma fecha no total a prazo e as contas separam amortização e juro', async () =>
    {
        await sql`UPDATE "CondicaoDePagamento" SET "juroCondPag" = 2 WHERE "codCondDePag" = ${ compra.codCondDePag }`;
        await sql`
            INSERT INTO "Parcelas" ( "codCondDePag", "numParcela", "codFormaDePag", "percentual", "numDias", "codUser" )
            VALUES ( ${ compra.codCondDePag }, 1, ${ compra.codFormaDePag }, 50, 30, 1 ),
                   ( ${ compra.codCondDePag }, 2, ${ compra.codFormaDePag }, 50, 60, 1 )
        `;

        try
        {
            const parcelas = ( valores: string[] ) => valores.map ( ( valor, indice ) =>
            (
                { numParcela: indice + 1, codFormaDePag: compra.codFormaDePag, valor, dtVencimento: Dia ( 30 * ( indice + 1 ) ) }
            ) );

            // 150,00 sem juros não fecha mais.
            const semJuros = await request ( app ).post ( BASE ).send ( NovaCompra ( '080000004', { parcelas: parcelas ( [ '75.00', '75.00' ] ) } ) );

            expect ( semJuros.status ).toBe ( 400 );
            expect ( semJuros.body.mensagem ).toContain ( 'total a prazo' );

            const gerado = await request ( app ).post ( `${ BASE }/parcelas` ).send
            ( {
                codCondDePag: compra.codCondDePag, dtEmissao: Dia ( -2 ), frete: '0.00', seguro: '0.00', despesas: '0.00',
                itens: [ { codProduto: compra.codProduto, quantidade: 3, valorUnitario: '50.00', desconto: '0.00' } ],
            } );

            expect ( gerado.body ).toMatchObject ( { vlrTotal: '150.00', juros: '4.51', totalAPrazo: '154.51' } );

            const criada = await request ( app ).post ( BASE ).send
            (
                NovaCompra ( '080000004', { parcelas: parcelas ( gerado.body.parcelas.map ( ( parcela: { valor: string } ) => parcela.valor ) ) } )
            );

            expect ( criada.status ).toBe ( 201 );
            expect ( criada.body.vlrTotal ).toBe ( '150.00' );

            const conta = ( numParcela: number ) => request ( app ).get ( `/api/contas-pagamento/080000004/55/01/${ compra.codForn }/${ numParcela }` );

            const primeira = ( await conta ( 1 ) ).body;
            const segunda  = ( await conta ( 2 ) ).body;

            expect ( primeira ).toMatchObject ( { juro: '3.00', vlrTotal: gerado.body.parcelas[ 0 ].valor } );
            expect ( ( Number ( primeira.valor ) + Number ( segunda.valor ) ).toFixed ( 2 ) ).toBe ( '150.00' );
        }
        finally
        {
            await sql`DELETE FROM "Parcelas" WHERE "codCondDePag" = ${ compra.codCondDePag }`;
            await sql`UPDATE "CondicaoDePagamento" SET "juroCondPag" = 0 WHERE "codCondDePag" = ${ compra.codCondDePag }`;
        }
    });

    it ( 'PATCH /api/compras/:id/cancelar retorna 409 quando há conta a pagar já baixada (RN007)', async () =>
    {
        const idStr = '080000003';
        const criada = await request ( app ).post ( BASE ).send ( NovaCompra ( idStr, { parcelas: [ { numParcela: 1, codFormaDePag: compra.codFormaDePag, valor: '150.00', dtVencimento: Dia ( 10 ) } ] } ) );
        expect ( criada.status ).toBe ( 201 );

        const contaId = `/api/contas-pagamento/${ idStr }/55/01/${ compra.codForn }/1`;
        const baixada = await request ( app ).patch ( `${ contaId }/baixar` ).send ( { dtBaixa: Dia ( 0 ) } );
        expect ( baixada.status ).toBe ( 200 );

        const compraId = `${ BASE }/${ idStr }/55/01/${ compra.codForn }`;
        const res = await request ( app ).patch ( `${ compraId }/cancelar` ).send ( { justificativaCancelamento: 'Tentando cancelar conta baixada' } );
        expect ( res.status ).toBe ( 409 );
        expect ( res.body.mensagem ).toContain ( 'contas a pagar já baixadas' );
    });
});
