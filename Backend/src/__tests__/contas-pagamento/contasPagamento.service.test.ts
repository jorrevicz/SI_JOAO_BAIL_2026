import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ContasPagamentoService } from '../../modules/contas-pagamento/contasPagamento.service';
import type { ContaAPagarId } from '../../modules/contas-pagamento/contasPagamento.repository';

const ID_TESTE: ContaAPagarId = { numero: '000000001', modelo: '01', serie: '01', codFornecedor: 1, parcela: 1 };

function MakeRepo
(
    over: Partial < Record < string, ReturnType < typeof vi.fn > > > = {}
)
{
    return {
        List:            vi.fn(),
        FindById:        vi.fn(),
        ExisteDocumento: vi.fn(),
        Create:          vi.fn(),
        ListAtivasPorDocumento: vi.fn(),
        Cancelar:        vi.fn(),
        Baixar:          vi.fn(),
        ...over,
    };
}

function MakeComprasRepo
(
    over: Partial < Record < string, ReturnType < typeof vi.fn > > > = {}
)
{
    return {
        FindById: vi.fn(),
        ListParcelas: vi.fn(),
        ...over,
    };
}

function MakeCondicoesRepo
(
    over: Partial < Record < string, ReturnType < typeof vi.fn > > > = {}
)
{
    return {
        FindById: vi.fn(),
        ...over,
    };
}

function MakeFornecedoresRepo
(
    over: Partial < Record < string, ReturnType < typeof vi.fn > > > = {}
)
{
    return {
        FindById: vi.fn(),
        ...over,
    };
}

function MakeFormasRepo
(
    over: Partial < Record < string, ReturnType < typeof vi.fn > > > = {}
)
{
    return {
        FindById: vi.fn(),
        ...over,
    };
}

describe ( 'ContasPagamentoService', () =>
{
    let repo:             ReturnType < typeof MakeRepo >;
    let fornecedoresRepo: ReturnType < typeof MakeFornecedoresRepo >;
    let formasRepo:       ReturnType < typeof MakeFormasRepo >;
    let comprasRepo:      ReturnType < typeof MakeComprasRepo >;
    let condicoesRepo:    ReturnType < typeof MakeCondicoesRepo >;
    let service:          ContasPagamentoService;

    beforeEach ( () =>
    {
        repo             = MakeRepo();
        fornecedoresRepo = MakeFornecedoresRepo();
        formasRepo       = MakeFormasRepo();
        comprasRepo      = MakeComprasRepo();
        condicoesRepo    = MakeCondicoesRepo();
        service          = new ContasPagamentoService ( repo as never, fornecedoresRepo as never, formasRepo as never, comprasRepo as never, condicoesRepo as never );
    });

    describe ( 'FindConta', () =>
    {
        it ( 'lança 404 quando a conta não existe', async () =>
        {
            repo.FindById.mockResolvedValue ( null );

            await expect ( service.FindConta ( ID_TESTE ) ).rejects.toMatchObject ( { status: 404 } );
        });

        it ( 'retorna a conta quando existe', async () =>
        {
            const conta = ID_TESTE;
            repo.FindById.mockResolvedValue ( conta );

            await expect ( service.FindConta ( ID_TESTE ) ).resolves.toMatchObject ( conta );
        });
    });

    describe ( 'CreateConta', () =>
    {
        const dados = { ...ID_TESTE, codFormaDePag: 2 } as never;

        it ( 'lança 400 quando o fornecedor informado não existe', async () =>
        {
            fornecedoresRepo.FindById.mockResolvedValue ( null );

            await expect ( service.CreateConta ( dados, 1 ) ).rejects.toMatchObject ( { status: 400 } );
            expect ( repo.Create ).not.toHaveBeenCalled();
        });

        it ( 'lança 400 quando a forma de pagamento informada não existe', async () =>
        {
            fornecedoresRepo.FindById.mockResolvedValue ( { codForn: 1 } );
            formasRepo.FindById.mockResolvedValue ( null );

            await expect ( service.CreateConta ( dados, 1 ) ).rejects.toMatchObject ( { status: 400 } );
            expect ( repo.Create ).not.toHaveBeenCalled();
        });

        it ( 'lança 409 quando já existe um documento com esta chave (número, modelo, série, fornecedor e parcela)', async () =>
        {
            fornecedoresRepo.FindById.mockResolvedValue ( { codForn: 1 } );
            formasRepo.FindById.mockResolvedValue ( { codFormaDePag: 2 } );
            repo.ExisteDocumento.mockResolvedValue ( true );

            await expect ( service.CreateConta ( dados, 1 ) ).rejects.toMatchObject ( { status: 409 } );
            expect ( repo.Create ).not.toHaveBeenCalled();
        });

        it ( 'delega ao repositório quando fornecedor e forma de pagamento existem e o documento é inédito', async () =>
        {
            const criada = ID_TESTE;
            fornecedoresRepo.FindById.mockResolvedValue ( { codForn: 1 } );
            formasRepo.FindById.mockResolvedValue ( { codFormaDePag: 2 } );
            repo.ExisteDocumento.mockResolvedValue ( false );
            repo.Create.mockResolvedValue ( criada );

            const resultado = await service.CreateConta ( dados, 1 );

            expect ( repo.ExisteDocumento ).toHaveBeenCalledWith
            (
                ID_TESTE
            );
            expect ( repo.Create ).toHaveBeenCalledWith ( dados, 1 );
            expect ( resultado ).toMatchObject ( criada );
        });
    });

    describe ( 'CancelarContasDaCompra', () =>
    {
        const COMPRA_ID = { numero: '000000001', modelo: '01', serie: '01', codForn: 1 };
        const DOCUMENTO = { numero: '000000001', modelo: '01', serie: '01', codFornecedor: 1 };
        const TRANSACAO = {} as never;

        it ( 'lança 404 quando a compra não existe', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( null );

            await expect (
                service.CancelarContasDaCompra ( COMPRA_ID, 'Compra cancelada', 1, TRANSACAO )
            ).rejects.toMatchObject ( { status: 404 } );
            expect ( repo.Cancelar ).not.toHaveBeenCalled();
        });

        it ( 'lança 409 quando a compra relacionada ainda está ativa', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( { ...COMPRA_ID, isActive: true } );

            await expect (
                service.CancelarContasDaCompra ( COMPRA_ID, 'Compra cancelada', 1, TRANSACAO )
            ).rejects.toMatchObject
            (
                { status: 409, message: 'As contas a pagar só podem ser excluídas a partir de uma compra cancelada.' }
            );
            expect ( repo.ListAtivasPorDocumento ).not.toHaveBeenCalled();
            expect ( repo.Cancelar ).not.toHaveBeenCalled();
        });

        it ( 'lança 409 quando há contas a pagar já baixadas', async () =>
        {
            const VALORES = { valor: '50.00', juro: '0.00', multa: '0.00', desconto: '0.00' };
            comprasRepo.FindById.mockResolvedValue ( { ...COMPRA_ID, isActive: false } );
            repo.ListAtivasPorDocumento.mockResolvedValue
            ([
                { ...DOCUMENTO, parcela: 1, ...VALORES, dtBaixa: new Date(), justificativaCancelamento: null },
            ]);

            await expect (
                service.CancelarContasDaCompra ( COMPRA_ID, 'Compra cancelada', 1, TRANSACAO )
            ).rejects.toMatchObject
            (
                { status: 409, message: 'Não é possível cancelar a compra pois existem contas a pagar já baixadas.' }
            );
            expect ( repo.Cancelar ).not.toHaveBeenCalled();
        });

        it ( 'exclui cada parcela do documento pela chave primária completa quando a compra está desativada', async () =>
        {
            const VALORES = { valor: '50.00', juro: '0.00', multa: '0.00', desconto: '0.00' };
            comprasRepo.FindById.mockResolvedValue ( { ...COMPRA_ID, isActive: false } );
            repo.ListAtivasPorDocumento.mockResolvedValue
            ([
                { ...DOCUMENTO, parcela: 1, ...VALORES, justificativaCancelamento: null },
                { ...DOCUMENTO, parcela: 2, ...VALORES, justificativaCancelamento: null },
            ]);
            repo.Cancelar.mockImplementation ( async ( id ) => ( { ...id, ...VALORES, justificativaCancelamento: 'Compra cancelada' } ) );

            const resultado = await service.CancelarContasDaCompra ( COMPRA_ID, 'Compra cancelada', 1, TRANSACAO );

            expect ( comprasRepo.FindById ).toHaveBeenCalledWith ( COMPRA_ID, TRANSACAO );
            expect ( repo.ListAtivasPorDocumento ).toHaveBeenCalledWith ( DOCUMENTO, TRANSACAO );
            expect ( repo.Cancelar ).toHaveBeenNthCalledWith ( 1, { ...DOCUMENTO, parcela: 1 }, 'Compra cancelada', 1, TRANSACAO );
            expect ( repo.Cancelar ).toHaveBeenNthCalledWith ( 2, { ...DOCUMENTO, parcela: 2 }, 'Compra cancelada', 1, TRANSACAO );
            expect ( resultado ).toHaveLength ( 2 );
            expect ( resultado[ 0 ] ).toMatchObject ( { parcela: 1, vlrTotal: '50.00' } );
        });

        it ( 'não faz nada quando a compra cancelada não tem contas a pagar', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( { ...COMPRA_ID, isActive: false } );
            repo.ListAtivasPorDocumento.mockResolvedValue ( [] );

            await expect ( service.CancelarContasDaCompra ( COMPRA_ID, 'Compra cancelada', 1, TRANSACAO ) ).resolves.toEqual ( [] );
            expect ( repo.Cancelar ).not.toHaveBeenCalled();
        });
    });

    describe ( 'BaixarConta', () =>
    {
        const DT_BAIXA = '2026-02-01';
        const VALORES  = { valor: '100.00', juro: '5.00', multa: '0.00', desconto: '0.00', valorBaixa: '105.00', dtVencimento: '2026-02-01' };
        const CONDICAO = { codCondDePag: 3, juroCondPag: '5.00', multaCondPag: '2.00', descontoCondPag: '10.00' };

        function ContaEmAberto ( over: Record < string, unknown > = {} )
        {
            return { ...ID_TESTE, ...VALORES, isActive: true, dtBaixa: null, ...over };
        }

        it ( 'lança 404 quando a conta não existe', async () =>
        {
            repo.FindById.mockResolvedValue ( null );

            await expect ( service.BaixarConta ( ID_TESTE, DT_BAIXA, 1 ) ).rejects.toMatchObject ( { status: 404 } );
            expect ( repo.Baixar ).not.toHaveBeenCalled();
        });

        it ( 'lança 409 quando a conta está cancelada', async () =>
        {
            repo.FindById.mockResolvedValue ( ContaEmAberto ( { isActive: false } ) );

            await expect ( service.BaixarConta ( ID_TESTE, DT_BAIXA, 1 ) ).rejects.toMatchObject ( { status: 409 } );
            expect ( repo.Baixar ).not.toHaveBeenCalled();
        });

        it ( 'lança 409 quando a conta já foi baixada', async () =>
        {
            repo.FindById.mockResolvedValue ( ContaEmAberto ( { dtBaixa: '2026-01-15' } ) );

            await expect ( service.BaixarConta ( ID_TESTE, DT_BAIXA, 1 ) ).rejects.toMatchObject
            (
                { status: 409, message: 'Esta conta a pagar já foi baixada.' }
            );
            expect ( repo.Baixar ).not.toHaveBeenCalled();
        });

        it ( 'lança 409 quando a baixa concorrente não atualiza nenhuma linha', async () =>
        {
            repo.FindById.mockResolvedValue ( ContaEmAberto() );
            comprasRepo.FindById.mockResolvedValue ( { codCondDePag: 3 } );
            condicoesRepo.FindById.mockResolvedValue ( CONDICAO );
            repo.Baixar.mockResolvedValue ( null );

            await expect ( service.BaixarConta ( ID_TESTE, DT_BAIXA, 1 ) ).rejects.toMatchObject ( { status: 409 } );
        });

        it ( 'busca a condição pela compra do mesmo documento', async () =>
        {
            repo.FindById.mockResolvedValue ( ContaEmAberto() );
            comprasRepo.FindById.mockResolvedValue ( { codCondDePag: 3 } );
            condicoesRepo.FindById.mockResolvedValue ( CONDICAO );
            repo.Baixar.mockResolvedValue ( ContaEmAberto ( { dtBaixa: DT_BAIXA } ) );

            await service.BaixarConta ( ID_TESTE, DT_BAIXA, 7 );

            expect ( comprasRepo.FindById ).toHaveBeenCalledWith ( { numero: '000000001', modelo: '01', serie: '01', codForn: 1 } );
            expect ( condicoesRepo.FindById ).toHaveBeenCalledWith ( 3 );
        });

        it ( 'grava multa da condição quando a baixa é posterior ao vencimento', async () =>
        {
            repo.FindById.mockResolvedValue ( ContaEmAberto() );
            comprasRepo.FindById.mockResolvedValue ( { codCondDePag: 3 } );
            condicoesRepo.FindById.mockResolvedValue ( CONDICAO );
            repo.Baixar.mockResolvedValue ( ContaEmAberto ( { dtBaixa: '2026-02-05', multa: '2.00', valorBaixa: '107.00' } ) );

            const resultado = await service.BaixarConta ( ID_TESTE, '2026-02-05', 7 );

            expect ( repo.Baixar ).toHaveBeenCalledWith
            (
                ID_TESTE,
                { dtBaixa: '2026-02-05', multa: '2.00', desconto: '0.00', valorBaixa: '107.00' },
                7
            );
            expect ( resultado ).toMatchObject ( { dtBaixa: '2026-02-05', valorBaixa: '107.00', vlrTotal: '107.00' } );
        });

        it ( 'grava desconto da condição quando a baixa é anterior ao vencimento', async () =>
        {
            repo.FindById.mockResolvedValue ( ContaEmAberto() );
            comprasRepo.FindById.mockResolvedValue ( { codCondDePag: 3 } );
            condicoesRepo.FindById.mockResolvedValue ( CONDICAO );
            repo.Baixar.mockResolvedValue ( ContaEmAberto ( { dtBaixa: '2026-01-20', desconto: '10.00', valorBaixa: '95.00' } ) );

            await service.BaixarConta ( ID_TESTE, '2026-01-20', 7 );

            expect ( repo.Baixar ).toHaveBeenCalledWith
            (
                ID_TESTE,
                { dtBaixa: '2026-01-20', multa: '0.00', desconto: '10.00', valorBaixa: '95.00' },
                7
            );
        });

        it ( 'não aplica multa nem desconto no dia do vencimento', async () =>
        {
            repo.FindById.mockResolvedValue ( ContaEmAberto() );
            comprasRepo.FindById.mockResolvedValue ( { codCondDePag: 3 } );
            condicoesRepo.FindById.mockResolvedValue ( CONDICAO );
            repo.Baixar.mockResolvedValue ( ContaEmAberto ( { dtBaixa: DT_BAIXA } ) );

            await service.BaixarConta ( ID_TESTE, DT_BAIXA, 7 );

            expect ( repo.Baixar ).toHaveBeenCalledWith
            (
                ID_TESTE,
                { dtBaixa: DT_BAIXA, multa: '0.00', desconto: '0.00', valorBaixa: '105.00' },
                7
            );
        });

        it ( 'mantém multa e desconto gravados quando a conta não tem compra correspondente', async () =>
        {
            repo.FindById.mockResolvedValue ( ContaEmAberto ( { multa: '1.00', desconto: '3.00' } ) );
            comprasRepo.FindById.mockResolvedValue ( null );
            repo.Baixar.mockResolvedValue ( ContaEmAberto ( { dtBaixa: '2026-03-01', multa: '1.00', desconto: '3.00', valorBaixa: '103.00' } ) );

            await service.BaixarConta ( ID_TESTE, '2026-03-01', 7 );

            expect ( condicoesRepo.FindById ).not.toHaveBeenCalled();
            expect ( repo.Baixar ).toHaveBeenCalledWith
            (
                ID_TESTE,
                { dtBaixa: '2026-03-01', multa: '1.00', desconto: '3.00', valorBaixa: '103.00' },
                7
            );
        });
    });

    describe ( 'PreviaBaixa', () =>
    {
        const VALORES  = { valor: '100.00', juro: '0.00', multa: '0.00', desconto: '0.00', valorBaixa: '100.00', dtVencimento: '2026-02-01' };
        const CONDICAO = { codCondDePag: 3, juroCondPag: '0.00', multaCondPag: '2.00', descontoCondPag: '10.00' };

        it ( 'lança 404 quando a conta não existe', async () =>
        {
            repo.FindById.mockResolvedValue ( null );

            await expect ( service.PreviaBaixa ( ID_TESTE, '2026-02-01' ) ).rejects.toMatchObject ( { status: 404 } );
        });

        it ( 'lança 409 quando a conta já foi baixada', async () =>
        {
            repo.FindById.mockResolvedValue ( { ...ID_TESTE, ...VALORES, isActive: true, dtBaixa: '2026-01-10' } );

            await expect ( service.PreviaBaixa ( ID_TESTE, '2026-02-01' ) ).rejects.toMatchObject ( { status: 409 } );
        });

        it ( 'devolve a multa, o total e a diferença sem gravar nada', async () =>
        {
            repo.FindById.mockResolvedValue ( { ...ID_TESTE, ...VALORES, isActive: true, dtBaixa: null } );
            comprasRepo.FindById.mockResolvedValue ( { codCondDePag: 3 } );
            condicoesRepo.FindById.mockResolvedValue ( CONDICAO );

            const previa = await service.PreviaBaixa ( ID_TESTE, '2026-02-10' );

            expect ( previa ).toEqual
            (
                { multa: '2.00', desconto: '0.00', vlrTotal: '102.00', diferenca: '2.00', situacao: 'atrasada' }
            );
            expect ( repo.Baixar ).not.toHaveBeenCalled();
        });

        it ( 'devolve diferença negativa no pagamento antecipado', async () =>
        {
            repo.FindById.mockResolvedValue ( { ...ID_TESTE, ...VALORES, isActive: true, dtBaixa: null } );
            comprasRepo.FindById.mockResolvedValue ( { codCondDePag: 3 } );
            condicoesRepo.FindById.mockResolvedValue ( CONDICAO );

            expect ( await service.PreviaBaixa ( ID_TESTE, '2026-01-25' ) ).toEqual
            (
                { multa: '0.00', desconto: '10.00', vlrTotal: '90.00', diferenca: '-10.00', situacao: 'antecipada' }
            );
        });
    });

    describe ( 'CreatePagamentosPorCompra', () =>
    {
        const COMPRA_ID = { numero: '000000001', modelo: '01', serie: '01', codForn: 1 };
        const TRANSACAO = {} as never;

        function MakeParcela ( numParcela: number, valor: string )
        {
            return {
                ...COMPRA_ID,
                numParcela,
                codFormaDePag: 2,
                valor,
                dtVencimento:  `2026-10-${ String ( 10 + numParcela ).padStart ( 2, '0' ) }`,
            };
        }

        it ( 'lança 404 quando a compra não existe', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( null );

            await expect ( service.CreatePagamentosPorCompra ( COMPRA_ID, '300.00', 1, TRANSACAO ) )
                .rejects.toMatchObject ( { status: 404 } );
            expect ( comprasRepo.ListParcelas ).not.toHaveBeenCalled();
            expect ( repo.Create ).not.toHaveBeenCalled();
        });

        it ( 'chama Create uma vez para cada parcela da compra', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( { ...COMPRA_ID, isActive: true } );
            comprasRepo.ListParcelas.mockResolvedValue
            ([
                MakeParcela ( 1, '100.00' ),
                MakeParcela ( 2, '100.00' ),
                MakeParcela ( 3, '100.00' ),
            ]);

            await service.CreatePagamentosPorCompra ( COMPRA_ID, '300.00', 1, TRANSACAO );

            expect ( comprasRepo.FindById ).toHaveBeenCalledWith ( COMPRA_ID, TRANSACAO );
            expect ( comprasRepo.ListParcelas ).toHaveBeenCalledWith ( COMPRA_ID, TRANSACAO );
            expect ( repo.Create ).toHaveBeenCalledTimes ( 3 );
        });

        it ( 'cria cada conta com a chave do documento, a parcela correspondente e a mesma transação', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( { ...COMPRA_ID, isActive: true } );
            comprasRepo.ListParcelas.mockResolvedValue ( [ MakeParcela ( 1, '60.00' ), MakeParcela ( 2, '40.00' ) ] );

            await service.CreatePagamentosPorCompra ( COMPRA_ID, '100.00', 7, TRANSACAO );

            expect ( repo.Create ).toHaveBeenNthCalledWith
            (
                1,
                expect.objectContaining ( { numero: '000000001', modelo: '01', serie: '01', codFornecedor: 1, parcela: 1, valor: '60.00', codFormaDePag: 2 } ),
                7,
                TRANSACAO
            );
            expect ( repo.Create ).toHaveBeenNthCalledWith
            (
                2,
                expect.objectContaining ( { numero: '000000001', modelo: '01', serie: '01', codFornecedor: 1, parcela: 2, valor: '40.00', codFormaDePag: 2 } ),
                7,
                TRANSACAO
            );
        });

        it ( 'cria as contas em aberto: sem dtBaixa e sem valorBaixa (calculado pelo repositório)', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( { ...COMPRA_ID, isActive: true } );
            comprasRepo.ListParcelas.mockResolvedValue ( [ MakeParcela ( 1, '60.00' ) ] );

            await service.CreatePagamentosPorCompra ( COMPRA_ID, '300.00', 1, TRANSACAO );

            const conta = repo.Create.mock.calls[ 0 ][ 0 ];

            expect ( conta.dtBaixa ).toBeUndefined();
            expect ( conta ).not.toHaveProperty ( 'valorBaixa' );
        });

        it ( 'chama Create uma única vez quando a compra tem apenas uma parcela', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( { ...COMPRA_ID, isActive: true } );
            comprasRepo.ListParcelas.mockResolvedValue ( [ MakeParcela ( 1, '300.00' ) ] );

            await service.CreatePagamentosPorCompra ( COMPRA_ID, '300.00', 1, TRANSACAO );

            expect ( repo.Create ).toHaveBeenCalledTimes ( 1 );
        });

        it ( 'separa a amortização (valor) do juro da condição em cada conta', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( { ...COMPRA_ID, codCondDePag: 3, isActive: true } );
            condicoesRepo.FindById.mockResolvedValue ( { codCondDePag: 3, juroCondPag: '2.00' } );
            // Fora de ordem de propósito: a decomposição segue o número da parcela.
            comprasRepo.ListParcelas.mockResolvedValue
            ([
                MakeParcela ( 4, '262.64' ), MakeParcela ( 1, '262.62' ), MakeParcela ( 3, '262.62' ), MakeParcela ( 2, '262.62' ),
            ]);

            await service.CreatePagamentosPorCompra ( COMPRA_ID, '1000.00', 1, TRANSACAO );

            const contas = repo.Create.mock.calls.map ( ( chamada ) => chamada[ 0 ] );
            const soma   = ( campo: 'valor' | 'juro' ) => contas.reduce ( ( total, conta ) => total + Math.round ( Number ( conta[ campo ] ) * 100 ), 0 );

            expect ( condicoesRepo.FindById ).toHaveBeenCalledWith ( 3, TRANSACAO );
            expect ( contas[ 0 ] ).toMatchObject ( { parcela: 1, valor: '242.62', juro: '20.00' } );
            expect ( soma ( 'valor' ) ).toBe ( 100000 );
            expect ( soma ( 'juro' ) ).toBe ( 5050 );
        });

        it ( 'não chama Create quando a compra não possui parcelas', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( { ...COMPRA_ID, isActive: true } );
            comprasRepo.ListParcelas.mockResolvedValue ( [] );

            await service.CreatePagamentosPorCompra ( COMPRA_ID, '300.00', 1, TRANSACAO );

            expect ( repo.Create ).not.toHaveBeenCalled();
        });
    });

    describe ( 'ValidarChave', () =>
    {
        const CHAVE = ID_TESTE;

        it ( 'lança 409 quando já existe um documento com esta chave (número, modelo, série, fornecedor e parcela)', async () =>
        {
            repo.ExisteDocumento.mockResolvedValue ( true );

            await expect ( service.ValidarChave ( CHAVE ) ).rejects.toMatchObject ( { status: 409 } );
        });

        it ( 'resolve quando o documento é inédito', async () =>
        {
            repo.ExisteDocumento.mockResolvedValue ( false );

            await expect ( service.ValidarChave ( CHAVE ) ).resolves.toEqual ( { valido: true } );
            expect ( repo.ExisteDocumento ).toHaveBeenCalledWith ( CHAVE );
        });
    });

});
