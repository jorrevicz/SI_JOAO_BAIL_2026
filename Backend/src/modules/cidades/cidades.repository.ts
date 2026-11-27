import type postgres from 'postgres';
import sql from '../../lib/db';
import type Cidades from '../../db/types/public/Cidades';
import type { CreateCidadeInput, UpdateCidadeInput } from './cidades.schema';

// Linha da listagem: a cidade acrescida do nome do estado (LEFT JOIN), exibido ao lado
// do "codEstado" nas tabelas do Frontend.
export interface CidadeListagem extends Cidades
{
    estado: string | null;
}

export class CidadesRepository
{
    async List
    (
        limit: number,
        afterId = 0,
        codEstado?: number,
        transaction?: postgres.TransactionSql
    ): Promise < CidadeListagem[] >
    {
        const client = transaction ?? sql;

        return client < CidadeListagem[] >`
            SELECT cidade.*,
                   estado."estado"
            FROM   "Cidades" cidade
            LEFT   JOIN "Estados" estado
                   ON estado."codEstado" = cidade."codEstado"
            WHERE  cidade."codCidade" > ${ afterId }
            ${ codEstado ? client`AND cidade."codEstado" = ${ codEstado }` : client`` }
            ORDER BY cidade."codCidade"
            LIMIT  ${ limit }
        `;
    }

    async FindById
    (
        id: number,
        transaction?: postgres.TransactionSql
    ): Promise < Cidades | null >
    {
        const client = transaction ?? sql;
        const [ row ] = await client < Cidades[] >`
            SELECT *
            FROM   "Cidades"
            WHERE  "codCidade" = ${ id }
        `;

        return row ?? null;
    }

    async Create
    (
        cidade: CreateCidadeInput,
        codUser: number,
        transaction?: postgres.TransactionSql
    ): Promise < Cidades >
    {
        const client = transaction ?? sql;
        const [ row ] = await client < Cidades[] >`
            INSERT INTO "Cidades"
            (
                "codEstado",
                "cidade",
                "ddd",
                "codUser"
            )
            VALUES
            (
                ${ cidade.codEstado },
                ${ cidade.cidade },
                ${ cidade.ddd ?? null },
                ${ codUser }
            )
            RETURNING *
        `;

        return row;
    }

    async Update
    (
        id: number,
        cidade: UpdateCidadeInput,
        codUser: number,
        transaction?: postgres.TransactionSql
    ): Promise < Cidades | null >
    {
        const client = transaction ?? sql;
        const [ row ] = await client < Cidades[] >`
            UPDATE "Cidades"
            SET    "codEstado" = ${ cidade.codEstado },
                   "cidade"    = ${ cidade.cidade },
                   "ddd"       = ${ cidade.ddd ?? null },
                   "codUser"   = ${ codUser },
                   "dtEdicao"  = CURRENT_TIMESTAMP
            WHERE  "codCidade" = ${ id }
            AND    "isActive"  = true
            RETURNING *
        `;

        return row ?? null;
    }

    async Delete
    (
        id: number,
        codUser: number,
        transaction?: postgres.TransactionSql
    ): Promise < { codCidade: number } | null >
    {
        const client = transaction ?? sql;
        const [ row ] = await client < { codCidade: number }[] >`
            UPDATE "Cidades"
            SET    "isActive"  = false,
                   "codUser"   = ${ codUser },
                   "dtEdicao"  = CURRENT_TIMESTAMP
            WHERE  "codCidade" = ${ id }
            AND    "isActive"  = true
            RETURNING "codCidade"
        `;
        
        return row ?? null;
    }

    async HasDependents
    (
        id: number,
        transaction?: postgres.TransactionSql
    ): Promise < boolean >
    {
        const client = transaction ?? sql;
        const [ row ] = await client`
            SELECT 1 FROM "Clientes"        WHERE "codCidade" = ${ id } AND "isActive" = true
            UNION ALL
            SELECT 1 FROM "Fornecedores"    WHERE "codCidade" = ${ id } AND "isActive" = true
            UNION ALL
            SELECT 1 FROM "Transportadoras" WHERE "codCidade" = ${ id } AND "isActive" = true
            LIMIT 1
        `;

        return !!row;
    }
}
