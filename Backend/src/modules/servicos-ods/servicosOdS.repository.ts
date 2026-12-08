import type postgres from 'postgres';
import sql from '../../lib/db';
import type ServicosOdS from '../../db/types/public/ServicosOdS';
import type { ServicoOdSItem } from '../ordens-servico/ordensServico.schema';

// Linha da execução: o serviço lançado na OS acrescido do nome do funcionário responsável
// por aquela execução, exibido ao lado do código no Frontend.
export interface ServicoOdSListagem extends ServicosOdS {
  funcionario: string | null;
}

export class ServicosOdSRepository {
  async ListByOS(
    numOdS: number,
    transaction?: postgres.TransactionSql
  ): Promise<ServicoOdSListagem[]> {
    const client = transaction ?? sql;
    return client<ServicoOdSListagem[]>`
            SELECT servicoOdS.*,
                   funcionario."funcionario"
            FROM   "ServicosOdS" servicoOdS
            LEFT   JOIN "Funcionarios" funcionario
                   ON funcionario."codFuncionario" = servicoOdS."codFuncionario"
            WHERE  servicoOdS."numOdS" = ${numOdS}
            AND    servicoOdS."isActive" = true
            ORDER BY servicoOdS."codServico"
        `;
  }

  async Create(
    numOdS: number,
    item: ServicoOdSItem,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<ServicosOdS> {
    const client = transaction ?? sql;
    const [row] = await client<ServicosOdS[]>`
            INSERT INTO "ServicosOdS"
            (
                "numOdS",
                "codServico",
                "qtdServico",
                "codFuncionario",
                "vlrUnitario",
                "codUser"
            )
            VALUES
            (
                ${numOdS},
                ${item.codServico},
                ${item.qtdServico},
                ${item.codFuncionario},
                (SELECT "valor" FROM "Servicos" WHERE "codServico" = ${item.codServico}),
                ${codUser}
            )
            ON CONFLICT ( "codServico", "numOdS" ) DO UPDATE
            SET "qtdServico" = EXCLUDED."qtdServico",
                "codFuncionario" = EXCLUDED."codFuncionario",
                "vlrUnitario" = EXCLUDED."vlrUnitario",
                "codUser" = EXCLUDED."codUser",
                "isActive" = true,
                "dtEdicao" = CURRENT_TIMESTAMP
            WHERE "ServicosOdS"."isActive" = false
            RETURNING *
        `;

    return row;
  }

  async Update(
    numOdS: number,
    codServico: number,
    item: ServicoOdSItem,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<ServicosOdS | null> {
    const client = transaction ?? sql;
    const [row] = await client<ServicosOdS[]>`
            UPDATE "ServicosOdS"
            SET "qtdServico"     = ${item.qtdServico},
                "codFuncionario" = ${item.codFuncionario},
                "codUser"        = ${codUser},
                "dtEdicao"       = CURRENT_TIMESTAMP
            WHERE "numOdS"     = ${numOdS}
            AND "codServico"   = ${codServico}
            AND "isActive"     = true
            RETURNING *
        `;

    return row ?? null;
  }

  async Delete(
    numOdS: number,
    codServico: number,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<void> {
    const client = transaction ?? sql;
    await client`
            UPDATE "ServicosOdS"
            SET "isActive" = false,
                "codUser"  = ${codUser},
                "dtEdicao" = CURRENT_TIMESTAMP
            WHERE "numOdS"     = ${numOdS}
            AND "codServico"   = ${codServico}
            AND "isActive"     = true
        `;
  }
}
