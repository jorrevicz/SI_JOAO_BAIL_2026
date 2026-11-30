import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotasFiscaisService } from '../../modules/notas-fiscais/notasFiscais.service';
import type { NotaFiscalId } from '../../modules/notas-fiscais/notasFiscais.repository';

// A NF-e tem as mesmas chaves da compra; no repositório de compras o fornecedor é `codForn`.
const NOTA_ID:   NotaFiscalId = { numero: '000000101', modelo: '55', serie: '01', codFornecedor: 3 };
const COMPRA_ID               = { numero: '000000101', modelo: '55', serie: '01', codForn: 3 };

// O objeto vazio faz as vezes da TransactionSql da compra (a nota roda dentro dela).
const TRANSACAO = {} as never;

const COMPRA_LANCADA =
{
    ...COMPRA_ID,
    dtEmissao:                 '2026-09-20',
    dtChegada:                 '2026-09-22',
    frete:                     '60.00',
    seguro:                    '20.00',
    despesas:                  '20.00',
    isActive:                  true,
    justificativaCancelamento: null,
};
const COMPRA_CANCELADA = { ...COMPRA_LANCADA, isActive: false, justificativaCancelamento: 'Nota devolvida' };

const ITENS_COMPRA =
[
    { codProduto: 7, produto: 'MOUSE',   undProduto: 'UN', quantidade: 5,  valorUnitario: '380.00', desconto: '0.00'   },
    { codProduto: 8, produto: 'TECLADO', undProduto: 'UN', quantidade: 10, valorUnitario: '210.00', desconto: '100.00' },
];

const PARCELAS = [ { numParcela: 1, codFormaDePag: 2, formaDePag: 'PIX', valor: '4000.00', dtVencimento: '2026-10-20' } ];

const NOTA_ATIVA     = { ...NOTA_ID, frete: '60.00', seguro: '20.00', despesas: '20.00', fornecedor: 'FORNECEDOR', isActive: true, justificativaCancelamento: null };
const NOTA_CANCELADA = { ...NOTA_ATIVA, isActive: false, justificativaCancelamento: 'Nota devolvida' };

type MockRepo = Record < string, ReturnType < typeof vi.fn > >;

function MakeMock ( metodos: string[] ): MockRepo
{
    const mock: MockRepo = {};

    for ( const metodo of metodos )
    {
        mock[ metodo ] = vi.fn();
    }

    return mock;
}

describe ( 'NotasFiscaisService', () =>
{
    let repo:        MockRepo;
    let comprasRepo: MockRepo;
    let service:     NotasFiscaisService;

    beforeEach ( () =>
    {
        repo        = MakeMock ( [ 'List', 'FindById', 'ListItens', 'Create', 'CreateItem', 'Cancelar' ] );
        comprasRepo = MakeMock ( [ 'FindById', 'ListItens', 'ListParcelas' ] );

        comprasRepo.FindById.mockResolvedValue     ( COMPRA_LANCADA );
        comprasRepo.ListItens.mockResolvedValue    ( ITENS_COMPRA );
        comprasRepo.ListParcelas.mockResolvedValue ( PARCELAS );
        repo.FindById.mockResolvedValue  ( null );
        repo.ListItens.mockResolvedValue ( ITENS_COMPRA );

        service = new NotasFiscaisService ( repo as never, comprasRepo as never );
    });

    describe ( 'ListNotasFiscais', () =>
    {
        it ( 'delega ao repo com cursor sobre a chave composta e acrescenta o total calculado', async () =>
        {
            repo.List.mockResolvedValue ( [ NOTA_ATIVA ] );

            const notas = await service.ListNotasFiscais ( 20, NOTA_ID, { codFornecedor: 3 } );

            expect ( repo.List ).toHaveBeenCalledWith ( 20, NOTA_ID, { codFornecedor: 3 } );
            expect ( repo.ListItens ).toHaveBeenCalledWith ( NOTA_ID );
            // 1.900,00 + 2.000,00 dos produtos + 100,00 de despesas da compra (sem impostos)
            expect ( notas[ 0 ] ).toMatchObject ( { ...NOTA_ID, vlrTotalNota: '4000.00' } );
        });
    });

    describe ( 'FindNotaFiscal (consulta da compra lançada)', () =>
    {
        it ( 'lança 404 quando a nota não existe', async () =>
        {
            await expect ( service.FindNotaFiscal ( NOTA_ID ) ).rejects.toMatchObject
            (
                { status: 404, message: 'Nota fiscal não encontrada.' }
            );
        });

        it ( 'devolve o cabeçalho, os itens com o valor do produto, os totais e as parcelas da compra', async () =>
        {
            repo.FindById.mockResolvedValue ( NOTA_ATIVA );

            const nota = await service.FindNotaFiscal ( NOTA_ID );

            expect ( repo.FindById ).toHaveBeenCalledWith ( NOTA_ID );
            expect ( comprasRepo.ListParcelas ).toHaveBeenCalledWith ( COMPRA_ID );
            expect ( nota ).toMatchObject
            ({
                ...NOTA_ID,
                totalProdutos:  '3900.00',
                totalDescontos: '100.00',
                vlrTotalNota:   '4000.00',
                parcelas:       PARCELAS,
            });
            expect ( nota ).not.toHaveProperty ( 'totalIcms' );
            expect ( nota.itens[ 1 ] ).toMatchObject ( { codProduto: 8, produto: 'TECLADO', valorProduto: '2000.00' } );
            expect ( nota.itens[ 1 ] ).not.toHaveProperty ( 'valorIcms' );
        });
    });

    describe ( 'GerarNotaDaCompra (gerada com o lançamento da compra)', () =>
    {
        const DADOS_NOTA = { fretePorConta: 'Emitente' as const, infoCompl: 'Entregar no balcão' };

        it ( 'grava o cabeçalho com as datas da compra e os itens copiados dela, na transação da compra', async () =>
        {
            await service.GerarNotaDaCompra ( COMPRA_ID, DADOS_NOTA, 1, TRANSACAO );

            expect ( comprasRepo.FindById ).toHaveBeenCalledWith  ( COMPRA_ID, TRANSACAO );
            expect ( comprasRepo.ListItens ).toHaveBeenCalledWith ( COMPRA_ID, TRANSACAO );
            expect ( repo.Create ).toHaveBeenCalledWith
            (
                NOTA_ID,
                { dhEmiNfe: '2026-09-20', dhSaiNfe: '2026-09-22', fretePorConta: 'Emitente', infoCompl: 'Entregar no balcão' },
                1,
                TRANSACAO
            );
            expect ( repo.CreateItem ).toHaveBeenCalledTimes ( 2 );
            expect ( repo.CreateItem ).toHaveBeenNthCalledWith
            (
                2,
                NOTA_ID,
                { codProduto: 8, quantidade: 10, valorUnitario: '210.00', desconto: '100.00' },
                1,
                TRANSACAO
            );
        });

        it ( 'grava informações complementares ausentes como null', async () =>
        {
            await service.GerarNotaDaCompra ( COMPRA_ID, { fretePorConta: 'Sem frete' }, 1, TRANSACAO );

            expect ( repo.Create.mock.calls[ 0 ][ 1 ] ).toMatchObject ( { fretePorConta: 'Sem frete', infoCompl: null } );
        });

        it ( 'lança 404 quando a compra não existe', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( null );

            await expect ( service.GerarNotaDaCompra ( COMPRA_ID, DADOS_NOTA, 1, TRANSACAO ) ).rejects.toMatchObject
            (
                { status: 404, message: 'Compra não encontrada.' }
            );
            expect ( repo.Create ).not.toHaveBeenCalled();
        });

        it ( 'lança 409 quando a compra está cancelada', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( COMPRA_CANCELADA );

            await expect ( service.GerarNotaDaCompra ( COMPRA_ID, DADOS_NOTA, 1, TRANSACAO ) ).rejects.toMatchObject
            (
                { status: 409, message: 'Não é possível gerar nota fiscal de uma compra cancelada.' }
            );
            expect ( repo.Create ).not.toHaveBeenCalled();
        });

        it ( 'lança 409 quando a compra já tem nota (no máximo uma por compra)', async () =>
        {
            repo.FindById.mockResolvedValue ( NOTA_ATIVA );

            await expect ( service.GerarNotaDaCompra ( COMPRA_ID, DADOS_NOTA, 1, TRANSACAO ) ).rejects.toMatchObject
            (
                { status: 409, message: 'Esta compra já possui nota fiscal.' }
            );
            expect ( repo.Create ).not.toHaveBeenCalled();
        });
    });

    describe ( 'CancelarNotaDaCompra (cancelada junto com a compra)', () =>
    {
        beforeEach ( () =>
        {
            comprasRepo.FindById.mockResolvedValue ( COMPRA_CANCELADA );
            repo.FindById.mockResolvedValue ( NOTA_ATIVA );
            repo.Cancelar.mockResolvedValue ( NOTA_CANCELADA );
        });

        it ( 'cancela a nota com a justificativa da compra, na transação da compra', async () =>
        {
            await expect
            (
                service.CancelarNotaDaCompra ( COMPRA_ID, 'Nota devolvida', 1, TRANSACAO )
            ).resolves.toEqual ( NOTA_CANCELADA );

            expect ( repo.FindById ).toHaveBeenCalledWith ( NOTA_ID, TRANSACAO );
            expect ( repo.Cancelar ).toHaveBeenCalledWith ( NOTA_ID, 'Nota devolvida', 1, TRANSACAO );
        });

        it ( 'lança 409 e não toca a nota enquanto a compra estiver ativa', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( COMPRA_LANCADA );

            await expect ( service.CancelarNotaDaCompra ( COMPRA_ID, 'motivo', 1, TRANSACAO ) ).rejects.toMatchObject
            (
                { status: 409, message: 'A nota fiscal só pode ser cancelada a partir de uma compra cancelada.' }
            );
            expect ( repo.Cancelar ).not.toHaveBeenCalled();
        });

        it ( 'lança 404 quando a compra não existe', async () =>
        {
            comprasRepo.FindById.mockResolvedValue ( null );

            await expect ( service.CancelarNotaDaCompra ( COMPRA_ID, 'motivo', 1, TRANSACAO ) ).rejects.toMatchObject
            (
                { status: 404, message: 'Compra não encontrada.' }
            );
        });

        it.each
        ([
            [ 'não tem nota',              null           ],
            [ 'tem a nota já cancelada',   NOTA_CANCELADA ],
        ])
        ( 'não faz nada quando a compra %s', async ( _rotulo, nota ) =>
        {
            repo.FindById.mockResolvedValue ( nota );

            await expect ( service.CancelarNotaDaCompra ( COMPRA_ID, 'motivo', 1, TRANSACAO ) ).resolves.toBeNull();
            expect ( repo.Cancelar ).not.toHaveBeenCalled();
        });
    });
});
