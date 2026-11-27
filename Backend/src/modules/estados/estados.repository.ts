import type postgres from 'postgres';
import sql from '../../lib/db';
import type Estados from '../../db/types/public/Estados';
import type { CreateEstadoInput, UpdateEstadoInput } from './estados.schema';

// Linha da listagem: o estado acrescido do nome do país (LEFT JOIN), exibido ao lado
// do "codPais" nas tabelas do Frontend.
export interface EstadoListagem extends Estados
{
  pais: string | null;
}

export class EstadosRepository 
{
  async List
  (
    limit: number, 
    afterId = 0, 
    codPais?: number, 
    transaction?: postgres.TransactionSql
  ): Promise < EstadoListagem[] > 
  {
    const client = transaction ?? sql;

    return client < EstadoListagem[] >`
      SELECT estado.*,
             pais."pais"
      FROM   "Estados" estado
      LEFT   JOIN "Paises" pais
             ON pais."codPais" = estado."codPais"
      WHERE  estado."codEstado" > ${ afterId } 
      ${ codPais ? client 
        `
            AND estado."codPais" = ${ codPais }
        ` : client``
      }
      ORDER BY estado."codEstado"
      LIMIT  ${ limit }
    `;
  }

    async FindById 
    ( 
        id: number, 
        transaction?: postgres.TransactionSql
    ): Promise < Estados | null > 
    {
        const client = transaction ?? sql;
        const [ row ] = await client < Estados[] >`
        SELECT * 
        FROM "Estados" 
        WHERE "codEstado" = ${ id } 
        `;
        
        return row ?? null;
    }

    async Create
    (
        estado: CreateEstadoInput, 
        codUser: number, 
        transaction?: postgres.TransactionSql
    ): Promise < Estados > 
    {
        const client = transaction ?? sql;
        const [ row ] = await client < Estados[] >`
        INSERT INTO "Estados" 
        (
            "codPais", 
            "uf", 
            "estado", 
            "codUser"
        )
        VALUES 
        (
            ${ estado.codPais }, 
            ${ estado.uf }, 
            ${ estado.estado }, 
            ${ codUser }
        )
        RETURNING *
        `;

        return row;
    }

    async Update
    (
        id: number, 
        estado: UpdateEstadoInput, 
        codUser: number, 
        transaction?: postgres.TransactionSql
    ): Promise < Estados | null > 
    {
        const client = transaction ?? sql;
        const [ row ] = await client < Estados[] >`
        UPDATE "Estados"
        SET    "codPais"   = ${ estado.codPais }, 
                "uf"       = ${ estado.uf }, 
                "estado"   = ${ estado.estado },
                "codUser"  = ${ codUser }, 
                "dtEdicao" = CURRENT_TIMESTAMP,
                "isActive"  = ${ estado.isActive }
        WHERE  "codEstado" = ${ id } 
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
  ): Promise < { codEstado: number } | null > 
  {
    const client = transaction ?? sql;
    const [ row ] = await client < { codEstado: number }[] >`
        UPDATE "Estados"
        SET    "isActive"  = false,
               "codUser"   = ${ codUser },
               "dtEdicao"  = CURRENT_TIMESTAMP
        WHERE  "codEstado" = ${ id }
        AND    "isActive"  = true
        RETURNING "codEstado"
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
      SELECT 1 
      FROM "Cidades"  
      WHERE "codEstado" = ${ id } 
      AND "isActive" = true
      UNION ALL
      SELECT 1 
      FROM "Veiculos" 
      WHERE "codEstado" = ${ id } 
      AND "isActive" = true
      LIMIT 1
    `;

    return !!row;
  }
}