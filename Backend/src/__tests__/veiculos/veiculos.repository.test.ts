import { describe, it, expect, afterAll } from 'vitest';
import sql from '../../lib/db';
import withTestTransaction from '../helpers/db-helper';
import { criarEstadoDeTeste } from '../helpers/fixtures';
import { VeiculosRepository } from '../../modules/veiculos/veiculos.repository';

const repo = new VeiculosRepository();

describe ( 'VeiculosRepository (rollback)', () =>
{
    afterAll ( async () =>
    {
        await sql.end();
    });

    it ( 'Create insere e FindById recupera dentro da transação', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const novo = await repo.Create
            (
                { placaVeiculo: 'TST0001', modeloVeiculo: 'Gol', marca: 'VW', codAntt: '00000001' },
                1,
                transaction
            );

            expect ( novo.codVeiculo ).toBeDefined();
            expect ( novo.placaVeiculo ).toBe ( 'TST0001' );

            const achado = await repo.FindById ( novo.codVeiculo, transaction );
            expect ( achado?.modeloVeiculo ).toBe ( 'Gol' );
        });
    });

    it ( 'Update altera os dados do veículo dentro da transação', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const novo = await repo.Create
            (
                { placaVeiculo: 'TST0002', modeloVeiculo: 'Gol', marca: 'VW', codAntt: '00000002' },
                1,
                transaction
            );

            const atualizado = await repo.Update
            (
                novo.codVeiculo,
                { placaVeiculo: 'TST0002', modeloVeiculo: 'Gol', marca: 'Fiat', codAntt: '00000002', isActive: true },
                1,
                transaction
            );

            expect ( atualizado?.marca ).toBe ( 'Fiat' );
        });
    });

    it ( 'Delete faz soft delete (isActive=false) dentro da transação', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const novo = await repo.Create
            (
                { placaVeiculo: 'TST0003', modeloVeiculo: 'Gol', marca: 'VW', codAntt: '00000003' },
                1,
                transaction
            );

            await repo.Delete ( novo.codVeiculo, 1, transaction );

            const achado = await repo.FindById ( novo.codVeiculo, transaction );
            expect ( achado?.isActive ).toBe ( false );

            const [ linhaCrua ] = await transaction < { isActive: boolean }[] >`
                SELECT "isActive" FROM "Veiculos" WHERE "codVeiculo" = ${ novo.codVeiculo }
            `;

            expect ( linhaCrua ).toBeDefined();
            expect ( linhaCrua.isActive ).toBe ( false );
        });
    });

    it ( 'HasDependents retorna false quando não há transportadoras ou NF-e vinculadas', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const novo = await repo.Create
            (
                { placaVeiculo: 'TST0004', modeloVeiculo: 'Gol', marca: 'VW', codAntt: '00000004' },
                1,
                transaction
            );

            const temDependentes = await repo.HasDependents ( novo.codVeiculo, transaction );
            expect ( temDependentes ).toBe ( false );
        });
    });

    it ( 'List devolve o nome do estado junto ao codEstado e nulo para veículo sem estado (LEFT JOIN)', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codEstado = await criarEstadoDeTeste ( transaction );

            const comEstado = await repo.Create
            (
                { placaVeiculo: 'TST0005', modeloVeiculo: 'Gol', marca: 'VW', codAntt: '00000005', codEstado },
                1,
                transaction
            );
            const semEstado = await repo.Create
            (
                { placaVeiculo: 'TST0006', modeloVeiculo: 'Gol', marca: 'VW', codAntt: '00000006' },
                1,
                transaction
            );

            const listados = await repo.List ( 2, comEstado.codVeiculo - 1, transaction );

            expect ( listados.map ( ( veiculo ) => veiculo.codVeiculo ) ).toEqual ( [ comEstado.codVeiculo, semEstado.codVeiculo ] );
            expect ( listados[ 0 ].estado ).toBe ( 'Estado de Teste' );
            expect ( listados[ 1 ].estado ).toBeNull();
        });
    });
});
