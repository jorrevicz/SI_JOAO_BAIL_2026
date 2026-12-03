import { describe, it, expect, afterAll } from 'vitest';
import sql from '../../lib/db';
import withTestTransaction from '../helpers/db-helper';
import { criarCidadeDeTeste, criarCondicaoDePagamentoDeTeste } from '../helpers/fixtures';
import { ClientesRepository } from '../../modules/clientes/clientes.repository';

const repo = new ClientesRepository();

describe ( 'ClientesRepository (rollback)', () =>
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

            const novo = await repo.Create
            (
                {
                    codCidade, cliente: 'Maria Oliveira',
                    tipoPessoa: 'FISICA', cepCl: '20511120', cpfCnpjCl: '12345678901', inscEstClSubTrib: '123456', foneCl: '5521988887777', email: 'teste@kaneko.com.br',
                },
                1,
                transaction
            );

            expect ( novo.codCliente ).toBeDefined();
            expect ( novo.cliente ).toBe ( 'Maria Oliveira' );

            const achado = await repo.FindById ( novo.codCliente, transaction );
            expect ( achado?.cliente ).toBe ( 'Maria Oliveira' );
        });
    });

    it ( 'Create e Update persistem o número residencial (numeroCl)', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );
            const dados =
            {
                codCidade, cliente: 'Maria Oliveira', tipoPessoa: 'FISICA' as const,
                enderecoCl: 'RUA DAS FLORES', numeroCl: 125,
                cepCl: '20511120', cpfCnpjCl: '12345678901', inscEstClSubTrib: '123456', foneCl: '5521988887777', email: 'teste@kaneko.com.br',
            };

            const novo = await repo.Create ( dados, 1, transaction );
            expect ( novo.numeroCl ).toBe ( 125 );

            const editado = await repo.Update ( novo.codCliente, { ...dados, numeroCl: 300, isActive: true } as never, 1, transaction );
            expect ( editado?.numeroCl ).toBe ( 300 );
        });
    });

    it ( 'Create persiste os dados pessoais (RG, nascimento, gênero, fone fixo e e-mail)', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );

            const novo = await repo.Create
            (
                {
                    codCidade, cliente: 'Maria Oliveira', tipoPessoa: 'FISICA',
                    cepCl: '20511120', cpfCnpjCl: '12345678901', inscEstClSubTrib: '123456', foneCl: '5521988887777', email: 'maria@kaneko.com.br',
                    foneFixo: '552133334444', apelido: 'MARI', rg: '123456789',
                    dtNascimento: '1990-05-10', genero: 'FEMININO',
                },
                1,
                transaction
            );

            expect ( novo.apelido ).toBe ( 'MARI' );
            expect ( novo.rg ).toBe ( '123456789' );
            expect ( novo.cpfCnpjCl ).toBe ( '12345678901' );
            expect ( novo.inscEstClSubTrib ).toBe ( '123456' );
            expect ( novo.genero ).toBe ( 'FEMININO' );
            expect ( novo.foneFixo ).toBe ( '552133334444' );
            expect ( novo.email ).toBe ( 'maria@kaneko.com.br' );
            expect ( new Date ( novo.dtNascimento! ).toISOString().slice ( 0, 10 ) ).toBe ( '1990-05-10' );
        });
    });

    it ( 'Update altera os dados do cliente dentro da transação', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );

            const novo = await repo.Create
            (
                {
                    codCidade, cliente: 'Cliente Original',
                    tipoPessoa: 'FISICA', cepCl: '20511120', cpfCnpjCl: '12345678901', inscEstClSubTrib: '123456', foneCl: '5521988887777', email: 'teste@kaneko.com.br',
                },
                1,
                transaction
            );

            const atualizado = await repo.Update
            (
                novo.codCliente,
                {
                    codCidade, cliente: 'Cliente Atualizado',
                    tipoPessoa: 'FISICA', cepCl: '20511120', cpfCnpjCl: '12345678901', inscEstClSubTrib: '123456', foneCl: '5521988887777', email: 'teste@kaneko.com.br',
                    isActive: true,
                },
                1,
                transaction
            );

            expect ( atualizado?.cliente ).toBe ( 'Cliente Atualizado' );
        });
    });

    it ( 'Delete faz soft delete (isActive=false) dentro da transação', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );

            const novo = await repo.Create
            (
                {
                    codCidade, cliente: 'Para Excluir',
                    tipoPessoa: 'FISICA', cepCl: '20511120', cpfCnpjCl: '12345678901', inscEstClSubTrib: '123456', foneCl: '5521988887777', email: 'teste@kaneko.com.br',
                },
                1,
                transaction
            );

            await repo.Delete ( novo.codCliente, 1, transaction );

            const achado = await repo.FindById ( novo.codCliente, transaction );
            expect ( achado?.isActive ).toBe ( false );

            const [ linhaCrua ] = await transaction < { isActive: boolean }[] >`
                SELECT "isActive" FROM "Clientes" WHERE "codCliente" = ${ novo.codCliente }
            `;

            expect ( linhaCrua ).toBeDefined();
            expect ( linhaCrua.isActive ).toBe ( false );
        });
    });

    it ( 'HasDependents retorna false quando não há contas a receber', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );

            const novo = await repo.Create
            (
                {
                    codCidade, cliente: 'Sem Dependentes',
                    tipoPessoa: 'FISICA', cepCl: '20511120', cpfCnpjCl: '12345678901', inscEstClSubTrib: '123456', foneCl: '5521988887777', email: 'teste@kaneko.com.br',
                },
                1,
                transaction
            );

            const temDependentes = await repo.HasDependents ( novo.codCliente, transaction );
            expect ( temDependentes ).toBe ( false );
        });
    });

    it ( 'List devolve o nome da cidade e a descrição da condição de pagamento (LEFT JOIN)', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade    = await criarCidadeDeTeste ( transaction );
            const codCondDePag = await criarCondicaoDePagamentoDeTeste ( transaction );

            const novo = await repo.Create
            (
                {
                    codCidade, codCondDePag, cliente: 'Cliente Enriquecido',
                    tipoPessoa: 'FISICA', cepCl: '20511120', cpfCnpjCl: '12345678901', inscEstClSubTrib: '123456', foneCl: '5521988887777', email: 'teste@kaneko.com.br',
                },
                1,
                transaction
            );

            const [ listado ] = await repo.List ( 1, novo.codCliente - 1, transaction );

            expect ( listado.codCliente ).toBe ( novo.codCliente );
            expect ( listado.cidade ).toBe ( 'Cidade de Teste' );
            expect ( listado.condicaoPagamento ).toBe ( 'CONDIÇÃO DE TESTE' );
        });
    });

    it ( 'List devolve condicaoPagamento nula quando o cliente não tem condição', async () =>
    {
        await withTestTransaction ( async ( transaction ) =>
        {
            const codCidade = await criarCidadeDeTeste ( transaction );

            const novo = await repo.Create
            (
                {
                    codCidade, cliente: 'Cliente Sem Condição',
                    tipoPessoa: 'FISICA', cepCl: '20511120', cpfCnpjCl: '12345678901', inscEstClSubTrib: '123456', foneCl: '5521988887777', email: 'teste@kaneko.com.br',
                },
                1,
                transaction
            );

            const [ listado ] = await repo.List ( 1, novo.codCliente - 1, transaction );

            expect ( listado.codCliente ).toBe ( novo.codCliente );
            expect ( listado.condicaoPagamento ).toBeNull();
        });
    });
});
