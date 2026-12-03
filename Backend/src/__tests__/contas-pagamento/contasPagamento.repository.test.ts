import { describe, it, expect, afterAll } from 'vitest';
import sql from '../../lib/db';
import withTestTransaction from '../helpers/db-helper';
import { criarFornecedorDeTeste, criarFormaDePagamentoDeTeste } from '../helpers/fixtures';
import { ContasPagamentoRepository } from '../../modules/contas-pagamento/contasPagamento.repository';
import type { ContaAPagarId } from '../../modules/contas-pagamento/contasPagamento.repository';

const repo = new ContasPagamentoRepository();

describe ( 'ContasPagamentoRepository (rollback)', () =>
{
    afterAll ( async () =>
    {
        await sql.end();
    });

    it ( 'Create insere e FindById recupera dentro da transação', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codFornecedor = await criarFornecedorDeTeste ( transaction );
            const codFormaDePag = await criarFormaDePagamentoDeTeste ( transaction );

            const nova = await repo.Create
            (
                {
                    numero:  '000000001',
                    modelo:  '01',
                    serie:   '01',
                    parcela: 1,
                    codFornecedor,
                    codFormaDePag,
                    dtVencimento: '2026-01-10', valor: '150.00',
                    juro: '0.00',
                    desconto: '0.00',
                    multa: '0.00', dtBaixa: '2026-01-15',
                } as never,
                1,
                transaction
            );

            expect ( nova.numero ).toBe ( '000000001' );
            expect ( parseFloat ( nova.valor! ) ).toBe ( 150.00 );
            expect ( parseFloat ( nova.valorBaixa! ) ).toBe ( 150.00 );
            expect ( nova.dtBaixa ).toEqual ( '2026-01-15' );
            expect ( nova.justificativaCancelamento ).toBeNull();

            const achada = await repo.FindById
            (
                { numero: '000000001', modelo: '01', serie: '01', codFornecedor, parcela: 1 },
                transaction
            );

            expect ( achada?.codFornecedor ).toBe ( codFornecedor );
        });
    });

    it ( 'Create grava a conta em aberto (dtBaixa nula) e valorBaixa como o valor total da conta', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codFornecedor = await criarFornecedorDeTeste ( transaction );
            const codFormaDePag = await criarFormaDePagamentoDeTeste ( transaction );

            const nova = await repo.Create
            (
                {
                    numero: '000000001', modelo: '01', serie: '01', parcela: 1,
                    codFornecedor, codFormaDePag,
                    dtVencimento: '2026-01-10', valor: '100.00',
                    juro: '5.00', desconto: '2.00', multa: '1.00',
                } as never,
                1,
                transaction
            );

            expect ( nova.dtBaixa ).toBeNull();
            expect ( nova.valorBaixa ).toBe ( '104.00' );
        });
    });

    it ( 'Baixar grava data, multa, desconto e valor da baixa só uma vez: a segunda tentativa não atualiza nenhuma linha', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codFornecedor = await criarFornecedorDeTeste ( transaction );
            const codFormaDePag = await criarFormaDePagamentoDeTeste ( transaction );
            const id: ContaAPagarId = { numero: '000000001', modelo: '01', serie: '01', codFornecedor, parcela: 1 };

            await repo.Create
            (
                {
                    ...id, codFormaDePag,
                    dtVencimento: '2026-01-10', valor: '100.00', juro: '0.00', desconto: '0.00', multa: '0.00',
                } as never,
                1,
                transaction
            );

            const dtBaixa = '2026-02-01';
            const baixada = await repo.Baixar
            (
                id,
                { dtBaixa, multa: '2.00', desconto: '0.00', valorBaixa: '102.00' },
                1,
                transaction
            );

            expect ( baixada?.dtBaixa ).toEqual ( dtBaixa );
            expect ( baixada?.multa ).toBe ( '2.00' );
            expect ( baixada?.desconto ).toBe ( '0.00' );
            expect ( baixada?.valorBaixa ).toBe ( '102.00' );
            expect
            (
                await repo.Baixar ( id, { dtBaixa: '2026-02-02', multa: '0.00', desconto: '0.00', valorBaixa: '100.00' }, 1, transaction )
            ).toBeNull();
        });
    });

    it ( 'ExisteDocumento retorna true quando já há conta com a mesma chave (numero/modelo/serie/fornecedor/parcela)', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codFornecedor = await criarFornecedorDeTeste ( transaction );
            const codFormaDePag = await criarFormaDePagamentoDeTeste ( transaction );

            await repo.Create
            (
                {
                    numero:  '000009001',
                    modelo:  '01',
                    serie:   '01',
                    parcela: 1,
                    codFornecedor,
                    codFormaDePag,
                    dtVencimento: '2026-01-10', valor: '100.00',
                    juro: '0.00',
                    desconto: '0.00',
                    multa: '0.00', valorBaixa: '100.00', dtBaixa: '2026-01-15',
                } as never,
                1,
                transaction
            );

            const existe = await repo.ExisteDocumento
            (
                { numero: '000009001', modelo: '01', serie: '01', codFornecedor, parcela: 1 },
                transaction
            );

            expect ( existe ).toBe ( true );
        });
    });

    it ( 'ExisteDocumento diferencia fornecedor e parcela: o mesmo número/modelo/série com outro fornecedor ou outra parcela é inédito', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codFornecedor = await criarFornecedorDeTeste ( transaction );
            const outroFornecedor = await criarFornecedorDeTeste ( transaction );
            const codFormaDePag = await criarFormaDePagamentoDeTeste ( transaction );

            const id = { numero: '000009002', modelo: '01', serie: '01', codFornecedor, parcela: 1 };

            await repo.Create
            (
                { ...id, codFormaDePag, dtVencimento: '2026-01-10', valor: '100.00', juro: '0.00', desconto: '0.00', multa: '0.00', valorBaixa: '100.00', dtBaixa: '2026-01-15' } as never,
                1,
                transaction
            );

            expect ( await repo.ExisteDocumento ( id, transaction ) ).toBe ( true );
            expect ( await repo.ExisteDocumento ( { ...id, parcela: 2 }, transaction ) ).toBe ( false );
            expect ( await repo.ExisteDocumento ( { ...id, codFornecedor: outroFornecedor }, transaction ) ).toBe ( false );
        });
    });

    it ( 'ExisteDocumento retorna false quando não há conta com a chave informada', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const existe = await repo.ExisteDocumento
            (
                { numero: '000009999', modelo: '01', serie: '01', codFornecedor: 999999, parcela: 1 },
                transaction
            );

            expect ( existe ).toBe ( false );
        });
    });

    it ( 'Cancelar desativa só a conta da chave primária completa, dentro da transação', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codFornecedor = await criarFornecedorDeTeste ( transaction );
            const codFormaDePag = await criarFormaDePagamentoDeTeste ( transaction );
            const id: ContaAPagarId = { numero: '000000004', modelo: '01', serie: '01', codFornecedor, parcela: 1 };
            const campos = { codFornecedor, codFormaDePag, dtVencimento: '2026-01-10', valor: '100.00', juro: '0.00', desconto: '0.00', multa: '0.00', valorBaixa: '100.00', dtBaixa: '2026-01-15' };

            await repo.Create ( { ...id, ...campos } as never, 1, transaction );
            await repo.Create ( { ...id, ...campos, parcela: 2 } as never, 1, transaction );

            const cancelada = await repo.Cancelar ( id, 'Compra desfeita pelo fornecedor', 1, transaction );

            expect ( cancelada!.justificativaCancelamento ).toBe ( 'Compra desfeita pelo fornecedor' );
            expect ( cancelada!.isActive ).toBe ( false );
            // A outra parcela do mesmo documento não é afetada.
            expect ( ( await repo.FindById ( { ...id, parcela: 2 }, transaction ) )!.isActive ).toBe ( true );
            // Já cancelada: não regrava.
            expect ( await repo.Cancelar ( id, 'De novo', 1, transaction ) ).toBeNull();
        });
    });

    it ( 'ListAtivasPorDocumento devolve só as parcelas não canceladas do documento', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codFornecedor = await criarFornecedorDeTeste ( transaction );
            const codFormaDePag = await criarFormaDePagamentoDeTeste ( transaction );
            const documento = { numero: '000000004', modelo: '01', serie: '01', codFornecedor };
            const campos    = { codFornecedor, codFormaDePag, dtVencimento: '2026-01-10', valor: '100.00', juro: '0.00', desconto: '0.00', multa: '0.00', valorBaixa: '100.00', dtBaixa: '2026-01-15' };

            await repo.Create ( { ...documento, ...campos, parcela: 1 } as never, 1, transaction );
            await repo.Create ( { ...documento, ...campos, parcela: 2 } as never, 1, transaction );
            await repo.Create ( { ...documento, ...campos, parcela: 3 } as never, 1, transaction );
            // Outro documento do mesmo fornecedor não entra na lista.
            await repo.Create ( { ...documento, ...campos, numero: '000000005', parcela: 1 } as never, 1, transaction );
            await repo.Cancelar ( { ...documento, parcela: 3 }, 'Cancelada antes', 1, transaction );

            const ativas = await repo.ListAtivasPorDocumento ( documento, transaction );

            expect ( ativas.map ( ( conta ) => conta.parcela ) ).toEqual ( [ 1, 2 ] );
        });
    });

    it ( 'List pagina por cursor composto (numero, modelo, serie, parcela)', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codFornecedor = await criarFornecedorDeTeste ( transaction );
            const codFormaDePag = await criarFormaDePagamentoDeTeste ( transaction );

            const primeira  = { numero: '000000006', modelo: '01', serie: '01', codFornecedor, parcela: 1 };
            const segunda   = { numero: '000000007', modelo: '01', serie: '01', codFornecedor, parcela: 1 };

            await repo.Create ( { ...primeira, codFornecedor, codFormaDePag, dtVencimento: '2026-01-10', valor: '100.00', juro: '0.00', desconto: '0.00', multa: '0.00', valorBaixa: '100.00', dtBaixa: '2026-01-15' } as never, 1, transaction );
            await repo.Create ( { ...segunda,  codFornecedor, codFormaDePag, dtVencimento: '2026-01-10', valor: '200.00', juro: '0.00', desconto: '0.00', multa: '0.00', valorBaixa: '100.00', dtBaixa: '2026-01-15' } as never, 1, transaction );

            const pagina = await repo.List ( 1, primeira, transaction );

            expect ( pagina ).toHaveLength ( 1 );
            expect ( pagina[0].numero ).toBe ( segunda.numero );
        });
    });

    it ( 'List devolve o nome do fornecedor e a descrição da forma de pagamento (LEFT JOIN)', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codFornecedor = await criarFornecedorDeTeste ( transaction );
            const codFormaDePag = await criarFormaDePagamentoDeTeste ( transaction );

            await repo.Create
            (
                {
                    numero: '000000001', modelo: '01', serie: '01', parcela: 1,
                    codFornecedor, codFormaDePag,
                    dtVencimento: '2026-01-10', valor: '100.00',
                    juro: '0.00', desconto: '0.00', multa: '0.00',
                } as never,
                1,
                transaction
            );

            const [ listada ] = await repo.List
            (
                1,
                { numero: '000000001', modelo: '01', serie: '01', codFornecedor, parcela: 0 },
                transaction
            );

            expect ( listada.codFornecedor ).toBe ( codFornecedor );
            expect ( listada.fornecedor ).toBe ( 'FORNECEDOR DE TESTE' );
            expect ( listada.formaDePag ).toBe ( 'FORMA DE TESTE' );
        });
    });
});
