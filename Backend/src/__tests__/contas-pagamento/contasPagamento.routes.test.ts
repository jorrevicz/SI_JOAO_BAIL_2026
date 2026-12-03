import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../app';
import sql from '../../lib/db';
import { FornecedoresRepository } from '../../modules/fornecedores/fornecedores.repository';
import { FormasPagamentoRepository } from '../../modules/formas-pagamento/formasPagamento.repository';

const BASE = '/api/contas-pagamento';

// Datas válidas padrão usadas nos payloads .
const DT_VENCIMENTO_ENVIO = '2026-01-10';
const DT_VENCIMENTO_ISO   = '2026-01-10';

function EsperarConta
(
    overrides: Record < string, unknown >
)
{
    return {
        numero:                     '000000000',
        modelo:                     '01',
        serie:                      '01',
        parcela:                    1,
        codFornecedor:              expect.any ( Number ),
        codFormaDePag:              expect.any ( Number ),
        dtVencimento:               null,
        valor:                      null,
        juro:                       '0.00',
        desconto:                   '0.00',
        multa:                      '0.00',
        vlrTotal:                   expect.any ( String ),
        valorBaixa:                 '10.00',
        dtBaixa:                    '2026-01-11',
        justificativaCancelamento:  null,
        codUser:                    1,
        isActive:                   true,
        dtCriacao:                  expect.any ( String ),
        dtEdicao:                   expect.any ( String ),
        ...overrides,
    };
}

describe ( 'ContasPagamento routes', () =>
{
    let codPais:        number;
    let codEstado:      number;
    let codCidade:      number;
    let codCondDePag:   number;
    let codFornecedor:  number;
    let codFormaDePag:  number;
    let outraFormaDePag: number;
    let codCondicaoBaixa: number;

    beforeAll ( async () =>
    {
        const [ pais ] = await sql < { codPais: number }[] >`
            INSERT INTO "Paises" ( "pais", "sigla", "ddi", "moeda", "codUser" )
            VALUES ( 'ROTACP', 'RC', '00', 'ZZZ', 1 )
            RETURNING "codPais"
        `;
        codPais = pais.codPais;

        const [ estado ] = await sql < { codEstado: number }[] >`
            INSERT INTO "Estados" ( "codPais", "uf", "estado", "codUser" )
            VALUES ( ${ codPais }, 'RC', 'Estado Rota CP', 1 )
            RETURNING "codEstado"
        `;
        codEstado = estado.codEstado;

        const [ cidade ] = await sql < { codCidade: number }[] >`
            INSERT INTO "Cidades" ( "codEstado", "cidade", "ddd", "codUser" )
            VALUES ( ${ codEstado }, 'Cidade Rota Contas Pagar', '11', 1 )
            RETURNING "codCidade"
        `;
        codCidade = cidade.codCidade;

        const [ condicao ] = await sql < { codCondDePag: number }[] >`
            INSERT INTO "CondicaoDePagamento" ( "descricao", "juroCondPag", "multaCondPag", "descontoCondPag", "codUser" )
            VALUES ( 'Condição Rota Contas Pagar', 0, 0, 0, 1 )
            RETURNING "codCondDePag"
        `;
        codCondDePag = condicao.codCondDePag;

        const fornecedor = await new FornecedoresRepository().Create
        (
            {
                codCidade, codCondDePag, fornecedor: 'Fornecedor Rota Contas Pagar',
                tipoPessoa: 'JURIDICA', cepForn: '01310100', foneForn: '551133331111', email: 'teste@kaneko.com.br',
                cpfCnpjForn: '11111111000101', inscEstSubTrib: '111111111111',
            },
            1
        );
        codFornecedor = fornecedor.codForn;

        const forma = await new FormasPagamentoRepository().Create ( { formaDePag: 'Forma Rota Contas Pagar', prazoCompensacao: 0 }, 1 );
        codFormaDePag = forma.codFormaDePag;

        const outraForma = await new FormasPagamentoRepository().Create ( { formaDePag: 'Outra Forma Rota Contas Pagar', prazoCompensacao: 0 }, 1 );
        outraFormaDePag = outraForma.codFormaDePag;

        // Condição da compra usada nos testes de baixa: multa de 2% e desconto de 10%.
        const [ condicaoBaixa ] = await sql < { codCondDePag: number }[] >`
            INSERT INTO "CondicaoDePagamento" ( "descricao", "juroCondPag", "multaCondPag", "descontoCondPag", "codUser" )
            VALUES ( 'Condição Baixa Contas Pagar', 0, 2, 10, 1 )
            RETURNING "codCondDePag"
        `;
        codCondicaoBaixa = condicaoBaixa.codCondDePag;
    });

    afterAll ( async () =>
    {
        await sql`DELETE FROM "ContasAPagar"       WHERE "codFornecedor" = ${ codFornecedor }`;
        await sql`DELETE FROM "Compras"             WHERE "codForn"       = ${ codFornecedor }`;
        await sql`DELETE FROM "CondicaoDePagamento" WHERE "codCondDePag"  = ${ codCondicaoBaixa }`;
        await sql`DELETE FROM "Fornecedores"        WHERE "codForn"       = ${ codFornecedor }`;
        await sql`DELETE FROM "FormaDePagamento"    WHERE "codFormaDePag" IN ( ${ codFormaDePag }, ${ outraFormaDePag } )`;
        await sql`DELETE FROM "CondicaoDePagamento" WHERE "codCondDePag"  = ${ codCondDePag }`;
        await sql`DELETE FROM "Cidades"             WHERE "codCidade"     = ${ codCidade }`;
        await sql`DELETE FROM "Estados"             WHERE "codEstado"     = ${ codEstado }`;
        await sql`DELETE FROM "Paises"              WHERE "codPais"       = ${ codPais }`;

        await sql.end();
    });

    it ( 'GET /api/contas-pagamento retorna 200 e um array', async () =>
    {
        const res = await request ( app ).get ( BASE );

        expect ( res.status ).toBe ( 200 );
        expect ( Array.isArray ( res.body ) ).toBe ( true );
    });

    it ( 'GET /api/contas-pagamento/:numero/:modelo/:serie/:parcela inexistente retorna 404', async () =>
    {
        const res = await request ( app ).get ( `${ BASE }/099999999/99/99/${ codFornecedor }/99` );

        expect ( res.status ).toBe ( 404 );
        expect ( res.body ).toEqual ( { mensagem: 'Conta a pagar não encontrada.' } );
    });

    it ( 'GET /api/contas-pagamento/validar com formato inválido retorna 400 com erros por campo', async () =>
    {
        const res = await request ( app ).get ( `${ BASE }/validar` ).query ( { numero: '1', modelo: 'ab', serie: '01', codFornecedor, parcela: 1 } );

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros ).toHaveProperty ( 'numero' );
        expect ( res.body.erros ).toHaveProperty ( 'modelo' );
    });

    it ( 'GET /api/contas-pagamento/validar com documento inédito retorna 200', async () =>
    {
        const res = await request ( app )
            .get ( `${ BASE }/validar` )
            .query ( { numero: '000000209', modelo: '01', serie: '01', codFornecedor, parcela: 1 } );

        expect ( res.status ).toBe ( 200 );
        expect ( res.body ).toEqual ( { valido: true } );
    });

    it ( 'GET /api/contas-pagamento/validar com documento já cadastrado retorna 409', async () =>
    {
        await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000210', modelo: '01', serie: '01', parcela: 1,
                codFornecedor, codFormaDePag, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '10.00', juro: '0.00', desconto: '0.00', multa: '0.00',
                dtBaixa: '2026-01-11',
            });

        const res = await request ( app )
            .get ( `${ BASE }/validar` )
            .query ( { numero: '000000210', modelo: '01', serie: '01', codFornecedor, parcela: 1 } );

        expect ( res.status ).toBe ( 409 );
        expect ( res.body ).toEqual ( { mensagem: 'Já existe um documento cadastrado com este número, modelo e série.' } );
    });

    it ( 'POST /api/contas-pagamento com payload vazio retorna 400 com erros por campo', async () =>
    {
        const res = await request ( app ).post ( BASE ).send ( {} );

        expect ( res.status ).toBe ( 400 );
        expect ( res.body ).toEqual
        ({
            mensagem: [
                'Too big: expected string to have <=2 characters',
                'O identificador deve conter apenas números.',
                'O identificador deve conter apenas números.',
                'Too big: expected string to have <=2 characters',
                'O identificador deve conter apenas números.',
                'O código da parcela deve ser um número.',
                'O código do fornecedor deve ser um número.',
                'A data de vencimento é inválida.',
                'O código da forma de pagamento deve ser um número.',
                'O valor do juro deve ser um decimal e positivo.',
                'O valor do desconto deve ser um decimal e positivo.',
                'O valor da multa deve ser um decimal e positivo.',
                'O valor da conta deve ser um decimal e positivo.',
            ].join ( '; ' ),
            erros: {
                numero:        'O identificador deve conter apenas números.',
                modelo:        'Too big: expected string to have <=2 characters',
                serie:         'Too big: expected string to have <=2 characters',
                parcela:       'O código da parcela deve ser um número.',
                codFornecedor: 'O código do fornecedor deve ser um número.',
                dtVencimento:  'A data de vencimento é inválida.',
                codFormaDePag: 'O código da forma de pagamento deve ser um número.',
                juro:          'O valor do juro deve ser um decimal e positivo.',
                desconto:      'O valor do desconto deve ser um decimal e positivo.',
                multa:         'O valor da multa deve ser um decimal e positivo.',
                valor:         'O valor da conta deve ser um decimal e positivo.',
            },
        });
    });

    it ( 'POST /api/contas-pagamento com número zero-preenchido retorna 400', async () =>
    {
        const res = await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000000', modelo: '01', serie: '01', parcela: 1,
                codFornecedor, codFormaDePag, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '100.00', juro: '0.00', desconto: '0.00', multa: '0.00',
                dtBaixa: '2026-01-11',
            });

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros ).toHaveProperty ( 'numero' );
    });

    it ( 'POST /api/contas-pagamento com modelo e série zero-preenchidos retorna 400', async () =>
    {
        const res = await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000211', modelo: '00', serie: '00', parcela: 1,
                codFornecedor, codFormaDePag, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '100.00', juro: '0.00', desconto: '0.00', multa: '0.00',
                dtBaixa: '2026-01-11',
            });

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros ).toHaveProperty ( 'modelo' );
        expect ( res.body.erros ).toHaveProperty ( 'serie' );
    });

    it ( 'POST /api/contas-pagamento com valor zero-preenchido retorna 400', async () =>
    {
        const res = await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000212', modelo: '01', serie: '01', parcela: 1,
                codFornecedor, codFormaDePag, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '0.00', juro: '0.00', desconto: '0.00', multa: '0.00',
                dtBaixa: '2026-01-11',
            });

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros ).toHaveProperty ( 'valor' );
    });

    it ( 'POST /api/contas-pagamento com fornecedor inexistente retorna 400', async () =>
    {
        const res = await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000201', modelo: '01', serie: '01', parcela: 1,
                codFornecedor: 999999, codFormaDePag, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '100.00', juro: '0.00', desconto: '0.00', multa: '0.00',
                dtBaixa: '2026-01-11',
            });

        expect ( res.status ).toBe ( 400 );
        expect ( res.body ).toEqual ( { mensagem: 'Fornecedor informado não existe.' } );
    });

    it ( 'POST /api/contas-pagamento com forma de pagamento inexistente retorna 400', async () =>
    {
        const res = await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000202', modelo: '01', serie: '01', parcela: 1,
                codFornecedor, codFormaDePag: 999999, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '100.00', juro: '0.00', desconto: '0.00', multa: '0.00',
                dtBaixa: '2026-01-11',
            });

        expect ( res.status ).toBe ( 400 );
        expect ( res.body ).toEqual ( { mensagem: 'Forma de pagamento informada não existe.' } );
    });

    it ( 'POST /api/contas-pagamento cria e retorna 201 com a conta completa', async () =>
    {
        const res = await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000203', modelo: '01', serie: '01', parcela: 1,
                codFornecedor, codFormaDePag, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '150.00', juro: '0.00', desconto: '0.00', multa: '0.00',
                dtBaixa: '2026-01-11',
            });

        expect ( res.status ).toBe ( 201 );
        expect ( res.body ).toEqual
        (
            EsperarConta
            ({
                numero: '000000203', codFornecedor, codFormaDePag,
                dtVencimento: DT_VENCIMENTO_ISO,
                valor: '150.00', juro: '0.00', desconto: '0.00', multa: '0.00',
                valorBaixa: '150.00',
            })
        );
    });

    it ( 'POST /api/contas-pagamento sem dtBaixa cria a conta em aberto, com valorBaixa igual ao valor total', async () =>
    {
        const res = await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000213', modelo: '01', serie: '01', parcela: 1,
                codFornecedor, codFormaDePag, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '100.00', juro: '5.00', desconto: '2.00', multa: '1.00',
            });

        expect ( res.status ).toBe ( 201 );
        expect ( res.body.dtBaixa ).toBeNull();
        expect ( res.body.valorBaixa ).toBe ( '104.00' );
        expect ( res.body.vlrTotal ).toBe ( '104.00' );
    });

    it ( 'PATCH /api/contas-pagamento/.../baixar registra a data da baixa de uma conta em aberto', async () =>
    {
        await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000214', modelo: '01', serie: '01', parcela: 1,
                codFornecedor, codFormaDePag, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '100.00', juro: '0.00', desconto: '0.00', multa: '0.00',
            });

        const url = `${ BASE }/000000214/01/01/${ codFornecedor }/1/baixar`;

        const res = await request ( app ).patch ( url ).send ( { dtBaixa: '2026-02-01' } );

        expect ( res.status ).toBe ( 200 );
        expect ( res.body.dtBaixa ).toBe ( '2026-02-01' );
        expect ( res.body.valorBaixa ).toBe ( '100.00' );

        const repetida = await request ( app ).patch ( url ).send ( { dtBaixa: '2026-02-02' } );

        expect ( repetida.status ).toBe ( 409 );
        expect ( repetida.body.mensagem ).toBe ( 'Esta conta a pagar já foi baixada.' );
    });

    it ( 'POST .../baixar/previa e PATCH .../baixar aplicam desconto e multa da condição da compra', async () =>
    {
        await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000215', modelo: '01', serie: '01', parcela: 1,
                codFornecedor, codFormaDePag, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '100.00', juro: '0.00', desconto: '0.00', multa: '0.00',
            });

        await sql`
            INSERT INTO "Compras"
            (
                "numero", "modelo", "serie", "codForn", "codCondDePag",
                "dtEmissao", "dtChegada", "dtEntrada", "frete", "seguro", "despesas", "codUser"
            )
            VALUES
            (
                '000000215', '01', '01', ${ codFornecedor }, ${ codCondicaoBaixa },
                '2026-01-01', '2026-01-02', '2026-01-02T10:00:00Z', 0, 0, 0, 1
            )
        `;

        const url = `${ BASE }/000000215/01/01/${ codFornecedor }/1/baixar`;

        const antecipada = await request ( app ).post ( `${ url }/previa` ).send ( { dtBaixa: '2026-01-05' } );

        expect ( antecipada.status ).toBe ( 200 );
        expect ( antecipada.body ).toEqual
        (
            { multa: '0.00', desconto: '10.00', vlrTotal: '90.00', diferenca: '-10.00', situacao: 'antecipada' }
        );

        const noDia = await request ( app ).post ( `${ url }/previa` ).send ( { dtBaixa: DT_VENCIMENTO_ENVIO } );

        expect ( noDia.body ).toMatchObject ( { diferenca: '0.00', situacao: 'no vencimento' } );

        const res = await request ( app ).patch ( url ).send ( { dtBaixa: '2026-01-20' } );

        expect ( res.status ).toBe ( 200 );
        expect ( res.body ).toMatchObject ( { multa: '2.00', desconto: '0.00', valorBaixa: '102.00', vlrTotal: '102.00' } );

        const depois = await request ( app ).post ( `${ url }/previa` ).send ( { dtBaixa: '2026-01-21' } );

        expect ( depois.status ).toBe ( 409 );
    });

    it ( 'data de baixa futura retorna 400 no cadastro, na prévia e na baixa', async () =>
    {
        const url           = `${ BASE }/000000299/01/01/1/1/baixar`;
        const dados         = { dtBaixa: '2999-01-01' };
        const respostas     =
        [
            await request ( app ).post ( BASE ).send ( dados ),
            await request ( app ).post ( `${ url }/previa` ).send ( dados ),
            await request ( app ).patch ( url ).send ( dados ),
        ];

        for ( const resposta of respostas )
        {
            expect ( resposta.status ).toBe ( 400 );
            expect ( resposta.body.erros.dtBaixa ).toBe ( 'A data da baixa não pode ser futura.' );
        }
    });

    it ( 'POST .../baixar/previa sem dtBaixa retorna 400 e de conta inexistente retorna 404', async () =>
    {
        const semData = await request ( app ).post ( `${ BASE }/000000215/01/01/${ codFornecedor }/1/baixar/previa` ).send ( {} );

        expect ( semData.status ).toBe ( 400 );
        expect ( semData.body.erros.dtBaixa ).toBe ( 'A data da baixa é inválida' );

        const inexistente = await request ( app )
            .post ( `${ BASE }/000000999/01/01/${ codFornecedor }/1/baixar/previa` )
            .send ( { dtBaixa: '2026-02-01' } );

        expect ( inexistente.status ).toBe ( 404 );
    });

    it ( 'PATCH /api/contas-pagamento/.../baixar sem dtBaixa retorna 400', async () =>
    {
        const res = await request ( app ).patch ( `${ BASE }/000000214/01/01/${ codFornecedor }/1/baixar` ).send ( {} );

        expect ( res.status ).toBe ( 400 );
        expect ( res.body.erros.dtBaixa ).toBe ( 'A data da baixa é inválida' );
    });

    it ( 'PATCH /api/contas-pagamento/.../baixar de conta inexistente retorna 404', async () =>
    {
        const res = await request ( app )
            .patch ( `${ BASE }/000000999/01/01/${ codFornecedor }/1/baixar` )
            .send ( { dtBaixa: '2026-02-01' } );

        expect ( res.status ).toBe ( 404 );
    });

    it ( 'POST /api/contas-pagamento com a mesma chave (número, modelo, série, fornecedor e parcela) retorna 409', async () =>
    {
        const res = await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000203', modelo: '01', serie: '01', parcela: 1,
                codFornecedor, codFormaDePag, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '150.00', juro: '0.00', desconto: '0.00', multa: '0.00',
                dtBaixa: '2026-01-11',
            });

        expect ( res.status ).toBe ( 409 );
        expect ( res.body ).toEqual ( { mensagem: 'Já existe um documento cadastrado com este número, modelo e série.' } );
    });

    it ( 'POST /api/contas-pagamento aceita outra parcela do mesmo documento e do mesmo fornecedor', async () =>
    {
        const res = await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000203', modelo: '01', serie: '01', parcela: 2,
                codFornecedor, codFormaDePag, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '150.00', juro: '0.00', desconto: '0.00', multa: '0.00',
                dtBaixa: '2026-01-11',
            });

        expect ( res.status ).toBe ( 201 );
        expect ( res.body ).toMatchObject ( { numero: '000000203', codFornecedor, parcela: 2 } );
    });

    it ( 'Sem edição, baixa, exclusão nem cancelamento avulso: PUT, PATCH .../baixa, PATCH .../cancelar e DELETE retornam 404', async () =>
    {
        await request ( app )
            .post ( BASE )
            .send ({
                numero: '000000206', modelo: '01', serie: '01', parcela: 1,
                codFornecedor, codFormaDePag, dtVencimento: DT_VENCIMENTO_ENVIO,
                valor: '80.00', juro: '0.00', desconto: '0.00', multa: '0.00',
                dtBaixa: '2026-01-11',
            });

        const id = `${ BASE }/000000206/01/01/${ codFornecedor }/1`;

        expect ( ( await request ( app ).put ( id ).send ( {} ) ).status ).toBe ( 404 );
        expect ( ( await request ( app ).patch ( `${ id }/baixa` ).send ( {} ) ).status ).toBe ( 404 );
        // A conta a pagar só é desativada pelo cancelamento da compra.
        expect ( ( await request ( app ).patch ( `${ id }/cancelar` ).send ( { justificativaCancelamento: 'Avulso' } ) ).status ).toBe ( 404 );
        expect ( ( await request ( app ).delete ( id ) ).status ).toBe ( 404 );

        const conta = await request ( app ).get ( id );
        expect ( conta.body ).toMatchObject ( { justificativaCancelamento: null, isActive: true } );
    });

});
