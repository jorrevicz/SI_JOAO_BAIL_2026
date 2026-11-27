import type postgres from 'postgres';
import sql from '../../lib/db';
import type Fornecedores from '../../db/types/public/Fornecedores';
import type { CreateFornecedorInput, UpdateFornecedorInput } from './fornecedores.schema';

// Linha da listagem: o fornecedor acrescido do nome da cidade e da descrição da
// condição de pagamento (LEFT JOIN), exibidos ao lado dos códigos nas tabelas do Frontend.
export interface FornecedorListagem extends Fornecedores
{
    cidade:            string | null;
    condicaoPagamento: string | null;
}

export class FornecedoresRepository
{
    async List
    (
        limit:   number,
        afterId = 0,
        transaction?: postgres.TransactionSql

    ): Promise < FornecedorListagem[] >
    {
        const client = transaction ?? sql;
        return client < FornecedorListagem[] >`
            SELECT fornecedor.*,
                   cidade."cidade",
                   condicao."descricao" AS "condicaoPagamento"
            FROM   "Fornecedores" fornecedor
            LEFT   JOIN "Cidades" cidade
                   ON cidade."codCidade" = fornecedor."codCidade"
            LEFT   JOIN "CondicaoDePagamento" condicao
                   ON condicao."codCondDePag" = fornecedor."codCondDePag"
            WHERE  fornecedor."codForn" > ${ afterId }
            ORDER BY fornecedor."codForn"
            LIMIT  ${ limit }
        `;
    };

    async FindById
    (
        id: number,
        transaction?: postgres.TransactionSql

    ): Promise < Fornecedores | null >
    {
        const client = transaction ?? sql;
        const [ row ] = await client < Fornecedores[] >`
            SELECT *
            FROM "Fornecedores"
            WHERE "codForn" = ${ id }
        `;

        return row ?? null;
    };

    async Create
    (
        forn:    CreateFornecedorInput,
        codUser: number,
        transaction?: postgres.TransactionSql

    ): Promise < Fornecedores >
    {
        const client = transaction ?? sql;
        const [ row ] = await client < Fornecedores[] >`
            INSERT INTO "Fornecedores"
            (
                "codCidade",
                "codCondDePag",
                "fornecedor",
                "nomeFantasia",
                "tipoPessoa",
                "enderecoForn",
                "numeroForn",
                "bairroForn",
                "cepForn",
                "foneForn",
                "cpfCnpjForn",
                "inscEstSubTrib",
                "foneFixo",
                "email",
                "apelido",
                "rg",
                "dtNascimento",
                "dtFundacao",
                "genero",
                "codUser"
            )
            VALUES
            (
                ${ forn.codCidade },
                ${ forn.codCondDePag },
                ${ forn.fornecedor },
                ${ forn.nomeFantasia    ?? null },
                ${ forn.tipoPessoa      ?? null },
                ${ forn.enderecoForn    ?? null },
                ${ forn.numeroForn      ?? null },
                ${ forn.bairroForn      ?? null },
                ${ forn.cepForn         ?? null },
                ${ forn.foneForn        ?? null },
                ${ forn.cpfCnpjForn     ?? null },
                ${ forn.inscEstSubTrib  ?? null },
                ${ forn.foneFixo        ?? null },
                ${ forn.email           ?? null },
                ${ forn.apelido         ?? null },
                ${ forn.rg              ?? null },
                ${ forn.dtNascimento    ?? null },
                ${ forn.dtFundacao      ?? null },
                ${ forn.genero          ?? null },
                ${ codUser }
            )
            RETURNING *
        `;

        return row;
    };

    async Update
    (
        id:      number,
        forn:    UpdateFornecedorInput,
        codUser: number,
        transaction?: postgres.TransactionSql

    ): Promise < Fornecedores | null >
    {
        const client = transaction ?? sql;
        const [ row ] = await client < Fornecedores[] >`
            UPDATE "Fornecedores"
            SET "codCidade"      = ${ forn.codCidade },
                "codCondDePag"   = ${ forn.codCondDePag },
                "fornecedor"     = ${ forn.fornecedor },
                "nomeFantasia"   = ${ forn.nomeFantasia    ?? null },
                "tipoPessoa"     = ${ forn.tipoPessoa      ?? null },
                "enderecoForn"   = ${ forn.enderecoForn    ?? null },
                "numeroForn"     = ${ forn.numeroForn      ?? null },
                "bairroForn"     = ${ forn.bairroForn      ?? null },
                "cepForn"        = ${ forn.cepForn         ?? null },
                "foneForn"       = ${ forn.foneForn        ?? null },
                "cpfCnpjForn"    = ${ forn.cpfCnpjForn     ?? null },
                "inscEstSubTrib" = ${ forn.inscEstSubTrib  ?? null },
                "foneFixo"       = ${ forn.foneFixo        ?? null },
                "email"          = ${ forn.email           ?? null },
                "apelido"        = ${ forn.apelido         ?? null },
                "rg"             = ${ forn.rg              ?? null },
                "dtNascimento"   = ${ forn.dtNascimento    ?? null },
                "dtFundacao"     = ${ forn.dtFundacao      ?? null },
                "genero"         = ${ forn.genero          ?? null },
                "codUser"        = ${ codUser },
                "dtEdicao"       = CURRENT_TIMESTAMP,
                "isActive"       = ${ forn.isActive }
            WHERE "codForn" = ${ id }
            AND "isActive"  = true
            RETURNING *
        `;

        return row ?? null;
    };

    async Delete
    (
        id:      number,
        codUser: number,
        transaction?: postgres.TransactionSql

    ): Promise < { codForn: number } | null >
    {
        const client = transaction ?? sql;
        const [ row ] = await client < { codForn: number }[] >`
            UPDATE "Fornecedores"
            SET "isActive"  = false,
                "codUser"   = ${ codUser },
                "dtEdicao"  = CURRENT_TIMESTAMP
            WHERE "codForn" = ${ id }
            AND "isActive"  = true
            RETURNING "codForn"
        `;

        return row ?? null;
    };

    async HasDependents
    (
        id: number,
        transaction?: postgres.TransactionSql

    ): Promise < boolean >
    {
        const client = transaction ?? sql;
        const [ { temDependentes } ] = await client`
            SELECT
                EXISTS ( SELECT 1 FROM "Compras"                 WHERE "codForn"       = ${ id } AND "isActive" = true )
                OR
                EXISTS ( SELECT 1 FROM "ProdutoFornecedor"       WHERE "codForn"       = ${ id } )
                OR
                EXISTS ( SELECT 1 FROM "ContasAPagar"            WHERE "codFornecedor" = ${ id } AND "isActive" = true )
                OR
                EXISTS ( SELECT 1 FROM "NotasFiscaisEletronicas" WHERE "codFornecedor" = ${ id } AND "isActive" = true )
                OR
                EXISTS ( SELECT 1 FROM "VeiculoNfe"              WHERE "codFornecedor" = ${ id } )
                AS "temDependentes"
        `;

        return temDependentes as boolean;
    };
}
