import { describe, it, expect, afterAll } from 'vitest';
import sql from '../../lib/db';
import withTestTransaction from '../helpers/db-helper';
import { criarCidadeDeTeste } from '../helpers/fixtures';
import { TransportadorasRepository } from '../../modules/transportadoras/transportadoras.repository';

const repo = new TransportadorasRepository();

describe ( 'TransportadorasRepository (rollback)', () =>
{
    afterAll ( async () =>
    {
        await sql.end();
    });

    it ( 'Create insere e FindById recupera dentro da transação', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );

            const nova = await repo.Create
            (
                {
                    codCidade,
                    transportadora: 'Expressa Logística Ltda',
                    tipoPessoa:     'JURIDICA',
                    cpfCnpjTransp:  '11111111000101',
                    inscEstTranspSubTrib:  '111111111111', cepTransp: '01310100', foneTransp: '5511988887777', email: 'teste@kaneko.com.br', dtFundacao: '2000-01-01',
                },
                1,
                transaction
            );

            expect ( nova.codTransp ).toBeDefined();
            expect ( nova.transportadora ).toBe ( 'Expressa Logística Ltda' );

            const achada = await repo.FindById ( nova.codTransp, transaction );
            expect ( achada?.transportadora ).toBe ( 'Expressa Logística Ltda' );
        });
    });

    it ( 'Create aceita transportadora sem inscrição estadual (opcional)', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );

            const nova = await repo.Create
            (
                {
                    codCidade,
                    transportadora: 'Sem IE Transportes',
                    tipoPessoa:     'JURIDICA',
                    cpfCnpjTransp:  '11111111000101',
                    cepTransp: '01310100', foneTransp: '5511988887777', email: 'teste@kaneko.com.br', dtFundacao: '2000-01-01',
                },
                1,
                transaction
            );

            expect ( nova.inscEstTranspSubTrib ).toBeNull();
        });
    });

    it ( 'Create e Update persistem o número residencial (numeroTransp)', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );
            const dados =
            {
                codCidade,
                transportadora: 'Expressa Logística Ltda',
                tipoPessoa:     'JURIDICA' as const,
                enderecoTransp: 'RUA DO PORTO',
                numeroTransp:   88,
                cpfCnpjTransp:  '11111111000101',
                inscEstTranspSubTrib:  '111111111111', cepTransp: '01310100', foneTransp: '5511988887777', email: 'teste@kaneko.com.br', dtFundacao: '2000-01-01',
            };

            const nova = await repo.Create ( dados as never, 1, transaction );
            expect ( nova.numeroTransp ).toBe ( 88 );

            const editada = await repo.Update ( nova.codTransp, { ...dados, numeroTransp: 90, isActive: true } as never, 1, transaction );
            expect ( editada?.numeroTransp ).toBe ( 90 );
        });
    });

    it ( 'Update altera os dados da transportadora dentro da transação', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );

            const nova = await repo.Create
            (
                {
                    codCidade,
                    transportadora: 'Transportadora Original',
                    tipoPessoa:     'JURIDICA',
                    cpfCnpjTransp:  '22222222000102',
                    inscEstTranspSubTrib:  '222222222222', cepTransp: '01310100', foneTransp: '5511988887777', email: 'teste@kaneko.com.br', dtFundacao: '2000-01-01',
                },
                1,
                transaction
            );

            const atualizada = await repo.Update
            (
                nova.codTransp,
                {
                    codCidade,
                    transportadora: 'Transportadora Atualizada',
                    tipoPessoa:     'JURIDICA',
                    cpfCnpjTransp:  '22222222000102',
                    inscEstTranspSubTrib:  '222222222222', cepTransp: '01310100', foneTransp: '5511988887777', email: 'teste@kaneko.com.br', dtFundacao: '2000-01-01',
                    isActive:       true,
                },
                1,
                transaction
            );

            expect ( atualizada?.transportadora ).toBe ( 'Transportadora Atualizada' );
            expect ( atualizada?.tipoPessoa ).toBe ( 'JURIDICA' );
        });
    });

    it ( 'Delete faz soft delete (isActive=false) dentro da transação', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );

            const nova = await repo.Create
            (
                {
                    codCidade,
                    transportadora: 'Para Excluir',
                    tipoPessoa:     'JURIDICA',
                    cpfCnpjTransp:  '33333333000103',
                    inscEstTranspSubTrib:  '333333333333', cepTransp: '01310100', foneTransp: '5511988887777', email: 'teste@kaneko.com.br', dtFundacao: '2000-01-01',
                },
                1,
                transaction
            );

            await repo.Delete ( nova.codTransp, 1, transaction );

            const achada = await repo.FindById ( nova.codTransp, transaction );
            expect ( achada?.isActive ).toBe ( false );

            const [ linhaCrua ] = await transaction < { isActive: boolean }[] >`
                SELECT "isActive" FROM "Transportadoras" WHERE "codTransp" = ${ nova.codTransp }
            `;

            expect ( linhaCrua ).toBeDefined();
            expect ( linhaCrua.isActive ).toBe ( false );
        });
    });

    it ( 'HasDependents retorna false quando não há compras ou NF-e vinculadas', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );

            const nova = await repo.Create
            (
                {
                    codCidade,
                    transportadora: 'Sem Dependentes',
                    tipoPessoa:     'JURIDICA',
                    cpfCnpjTransp:  '44444444000104',
                    inscEstTranspSubTrib:  '444444444444', cepTransp: '01310100', foneTransp: '5511988887777', email: 'teste@kaneko.com.br', dtFundacao: '2000-01-01',
                },
                1,
                transaction
            );

            const temDependentes = await repo.HasDependents ( nova.codTransp, transaction );
            expect ( temDependentes ).toBe ( false );
        });
    });

    it ( 'Create persiste os dados de pessoa física (RG, apelido, nascimento, gênero)', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );

            const nova = await repo.Create
            (
                {
                    codCidade, transportadora: 'Carlos Frete', tipoPessoa: 'FISICA',
                    cpfCnpjTransp: '12345678901', inscEstTranspSubTrib: '111111',
                    cepTransp: '01310100', foneTransp: '5511988887777', foneFixo: '551133334444',
                    email: 'carlos@kaneko.com.br', apelido: 'CARLINHOS', rg: '123456789',
                    dtNascimento: '1980-03-20', genero: 'MASCULINO',
                },
                1,
                transaction
            );

            expect ( nova.rg ).toBe ( '123456789' );
            expect ( nova.apelido ).toBe ( 'CARLINHOS' );
            expect ( nova.genero ).toBe ( 'MASCULINO' );
            expect ( nova.cepTransp ).toBe ( '01310100' );
            expect ( nova.foneFixo ).toBe ( '551133334444' );
        });
    });

    it ( 'List devolve o nome da cidade e a placa do veículo (LEFT JOIN)', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );
            const [ veiculo ] = await transaction < { codVeiculo: number }[] >`
                INSERT INTO "Veiculos" ( "placaVeiculo", "modeloVeiculo", "marca", "codAntt", "codUser" )
                VALUES ( 'TST0007', 'Gol', 'VW', '00000007', 1 )
                RETURNING "codVeiculo"
            `;

            const nova = await repo.Create
            (
                {
                    codCidade,
                    codVeiculo:     veiculo.codVeiculo,
                    transportadora: 'Transportadora Enriquecida',
                    tipoPessoa:     'JURIDICA',
                    cpfCnpjTransp:  '11111111000101',
                    inscEstTranspSubTrib:  '111111111111', cepTransp: '01310100', foneTransp: '5511988887777', email: 'teste@kaneko.com.br', dtFundacao: '2000-01-01',
                },
                1,
                transaction
            );

            const [ listada ] = await repo.List ( 1, nova.codTransp - 1, transaction );

            expect ( listada.codTransp ).toBe ( nova.codTransp );
            expect ( listada.cidade ).toBe ( 'Cidade de Teste' );
            expect ( listada.placaVeiculo ).toBe ( 'TST0007' );
        });
    });
});
