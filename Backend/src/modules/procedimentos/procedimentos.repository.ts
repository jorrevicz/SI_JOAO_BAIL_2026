import type postgres from 'postgres';
import sql from '../../lib/db';
import type Procedimentos from '../../db/types/public/Procedimentos';
import type { CreateProcedimentoInput, UpdateProcedimentoInput } from './procedimentos.schema';

export class ProcedimentosRepository {
  async List(
    limit: number,
    afterId = 0,
    transaction?: postgres.TransactionSql
  ): Promise<Procedimentos[]> {
    const client = transaction ?? sql;
    return client<Procedimentos[]>`
            SELECT *
            FROM "Procedimentos"
            WHERE "codProcedimento" > ${afterId}
            ORDER BY "codProcedimento"
            LIMIT ${limit}
        `;
  }

  // Procedimentos ativos, na ordem definida na página Procedimentos: a checklist com que
  // toda OS nasce.
  async ListAtivos(transaction?: postgres.TransactionSql): Promise<Procedimentos[]> {
    const client = transaction ?? sql;
    return client<Procedimentos[]>`
            SELECT *
            FROM "Procedimentos"
            WHERE "isActive" = true
            ORDER BY "ordem", "codProcedimento"
        `;
  }

  // Grava a ordem da lista: cada código recebe a sua posição (1, 2, 3…).
  async Reordenar(
    codigos: number[],
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<void> {
    const client = transaction ?? sql;

    for (const [indice, codigo] of codigos.entries()) {
      await client`
            UPDATE "Procedimentos"
            SET "ordem" = ${indice + 1}, "codUser" = ${codUser}, "dtEdicao" = CURRENT_TIMESTAMP
            WHERE "codProcedimento" = ${codigo}
        `;
    }
  }

  async FindById(id: number, transaction?: postgres.TransactionSql): Promise<Procedimentos | null> {
    const client = transaction ?? sql;
    const [row] = await client<Procedimentos[]>`
            SELECT *
            FROM "Procedimentos"
            WHERE "codProcedimento" = ${id}
        `;

    return row ?? null;
  }

  async Create(
    procedimento: CreateProcedimentoInput,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<Procedimentos> {
    const client = transaction ?? sql;
    const [row] = await client<Procedimentos[]>`
            INSERT INTO "Procedimentos"
            (
                "procedimento",
                "ordem",
                "codUser"
            )
            VALUES
            (
                ${procedimento.procedimento},
                ( SELECT COALESCE ( MAX ( "ordem" ), 0 ) + 1 FROM "Procedimentos" ),
                ${codUser}
            )
            RETURNING *
        `;

    return row;
  }

  // Sem filtro de `isActive`: a edição também reativa um procedimento excluído.
  async Update(
    id: number,
    procedimento: UpdateProcedimentoInput,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<Procedimentos | null> {
    const client = transaction ?? sql;
    const [row] = await client<Procedimentos[]>`
            UPDATE "Procedimentos"
            SET "procedimento"     = ${procedimento.procedimento},
                "codUser"          = ${codUser},
                "dtEdicao"         = CURRENT_TIMESTAMP,
                "isActive"         = ${procedimento.isActive}
            WHERE "codProcedimento" = ${id}
            RETURNING *
        `;

    return row ?? null;
  }

  async Delete(
    id: number,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<{ codProcedimento: number } | null> {
    const client = transaction ?? sql;
    const [row] = await client<{ codProcedimento: number }[]>`
            UPDATE "Procedimentos"
            SET "isActive"  = false,
                "codUser"   = ${codUser},
                "dtEdicao"  = CURRENT_TIMESTAMP
            WHERE "codProcedimento" = ${id}
            AND "isActive"          = true
            RETURNING "codProcedimento"
        `;

    return row ?? null;
  }

  async HasDependents(id: number, transaction?: postgres.TransactionSql): Promise<boolean> {
    const client = transaction ?? sql;
    const [row] = await client`
            SELECT 1
            FROM "ProcedimentosOdS"
            WHERE "codProcedimento" = ${id}
            AND "isActive" = true
            LIMIT 1
        `;

    return !!row;
  }
}
