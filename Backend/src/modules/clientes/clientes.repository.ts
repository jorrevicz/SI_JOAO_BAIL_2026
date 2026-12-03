import type postgres from 'postgres';
import sql from '../../lib/db';
import type Clientes from '../../db/types/public/Clientes';
import type { CreateClienteInput, UpdateClienteInput } from './clientes.schema';

// Linha da listagem: o cliente acrescido do nome da cidade e da descrição da
// condição de pagamento (LEFT JOIN), exibidos ao lado dos códigos nas tabelas do Frontend.
export interface ClienteListagem extends Clientes
{
    cidade:            string | null;
    condicaoPagamento: string | null;
}

export class ClientesRepository
{
    async List
    (
        limit:   number,
        afterId = 0,
        transaction?: postgres.TransactionSql

    ): Promise < ClienteListagem[] >
    {
        const client = transaction ?? sql;
        return client < ClienteListagem[] >`
            SELECT cliente.*,
                   cidade."cidade",
                   condicao."descricao" AS "condicaoPagamento"
            FROM   "Clientes" cliente
            LEFT   JOIN "Cidades" cidade
                   ON cidade."codCidade" = cliente."codCidade"
            LEFT   JOIN "CondicaoDePagamento" condicao
                   ON condicao."codCondDePag" = cliente."codCondDePag"
            WHERE  cliente."codCliente" > ${ afterId }
            ORDER BY cliente."codCliente"
            LIMIT  ${ limit }
        `;
    };

    async FindById
    (
        id: number,
        transaction?: postgres.TransactionSql

    ): Promise < Clientes | null >
    {
        const client = transaction ?? sql;
        const [ row ] = await client < Clientes[] >`
            SELECT *
            FROM "Clientes"
            WHERE "codCliente" = ${ id }
        `;

        return row ?? null;
    };

    async Create
    (
        cliente:    CreateClienteInput,
        codUser: number,
        transaction?: postgres.TransactionSql

    ): Promise < Clientes >
    {
        const client = transaction ?? sql;
        const [ row ] = await client < Clientes[] >`
            INSERT INTO "Clientes"
            (
                "codCidade",
                "cliente",
                "tipoPessoa",
                "codCondDePag",
                "enderecoCl",
                "numeroCl",
                "bairroCl",
                "cepCl",
                "foneCl",
                "cpfCnpjCl",
                "inscEstClSubTrib",
                "foneFixo",
                "email",
                "apelido",
                "nomeFantasia",
                "rg",
                "dtNascimento",
                "dtFundacao",
                "genero",
                "codUser"
            )
            VALUES
            (
                ${ cliente.codCidade },
                ${ cliente.cliente },
                ${ cliente.tipoPessoa   ?? null },
                ${ cliente.codCondDePag ?? null },
                ${ cliente.enderecoCl   ?? null },
                ${ cliente.numeroCl     ?? null },
                ${ cliente.bairroCl     ?? null },
                ${ cliente.cepCl        ?? null },
                ${ cliente.foneCl       ?? null },
                ${ cliente.cpfCnpjCl    ?? null },
                ${ cliente.inscEstClSubTrib    ?? null },
                ${ cliente.foneFixo     ?? null },
                ${ cliente.email        ?? null },
                ${ cliente.apelido      ?? null },
                ${ cliente.nomeFantasia ?? null },
                ${ cliente.rg           ?? null },
                ${ cliente.dtNascimento ?? null },
                ${ cliente.dtFundacao   ?? null },
                ${ cliente.genero       ?? null },
                ${ codUser }
            )
            RETURNING *
        `;

        return row;
    };

    async Update
    (
        id:      number,
        cliente:    UpdateClienteInput,
        codUser: number,
        transaction?: postgres.TransactionSql

    ): Promise < Clientes | null >
    {
        const client = transaction ?? sql;
        const [ row ] = await client < Clientes[] >`
            UPDATE "Clientes"
            SET "codCidade"    = ${ cliente.codCidade },
                "cliente"      = ${ cliente.cliente },
                "tipoPessoa"   = ${ cliente.tipoPessoa   ?? null },
                "codCondDePag" = ${ cliente.codCondDePag ?? null },
                "enderecoCl"   = ${ cliente.enderecoCl   ?? null },
                "numeroCl"     = ${ cliente.numeroCl     ?? null },
                "bairroCl"     = ${ cliente.bairroCl     ?? null },
                "cepCl"        = ${ cliente.cepCl        ?? null },
                "foneCl"       = ${ cliente.foneCl       ?? null },
                "cpfCnpjCl"    = ${ cliente.cpfCnpjCl    ?? null },
                "inscEstClSubTrib"    = ${ cliente.inscEstClSubTrib    ?? null },
                "foneFixo"     = ${ cliente.foneFixo     ?? null },
                "email"        = ${ cliente.email        ?? null },
                "apelido"      = ${ cliente.apelido      ?? null },
                "nomeFantasia" = ${ cliente.nomeFantasia ?? null },
                "rg"           = ${ cliente.rg           ?? null },
                "dtNascimento" = ${ cliente.dtNascimento ?? null },
                "dtFundacao"   = ${ cliente.dtFundacao   ?? null },
                "genero"       = ${ cliente.genero       ?? null },
                "codUser"      = ${ codUser },
                "dtEdicao"     = CURRENT_TIMESTAMP,
                "isActive"     = ${ cliente.isActive }
            WHERE "codCliente" = ${ id }
            AND "isActive"     = true
            RETURNING *
        `;

        return row ?? null;
    };

    async Delete
    (
        id:      number,
        codUser: number,
        transaction?: postgres.TransactionSql

    ): Promise < { codCliente: number } | null >
    {
        const client = transaction ?? sql;
        const [ row ] = await client < { codCliente: number }[] >`
            UPDATE "Clientes"
            SET "isActive"   = false,
                "codUser"    = ${ codUser },
                "dtEdicao"   = CURRENT_TIMESTAMP
            WHERE "codCliente" = ${ id }
            AND "isActive"   = true
            RETURNING "codCliente"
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
        const [ row ] = await client`
            SELECT 1
            FROM "ContasAReceber"
            WHERE "codCliente" = ${ id }
            AND "isActive" = true
            LIMIT 1
        `;

        return !!row;
    };
}
