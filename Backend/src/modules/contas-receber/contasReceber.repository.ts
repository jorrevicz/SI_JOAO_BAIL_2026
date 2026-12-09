import type postgres from 'postgres';
import sql from '../../lib/db';
import type ContasAReceber from '../../db/types/public/ContasAReceber';
import type { ChaveContaAReceber } from './contasReceber.schema';

export interface ContaAReceberId {
  numero: string;
  modelo: string;
  serie: string;
  codCliente: number;
  parcela: number;
}

// Dados de uma conta gerada pela origem: nasce em aberto, sem baixa.
export interface CreateContaAReceberInput extends ContaAReceberId {
  codFormaDePag: number;
  dtVencimento: string;
  valor: string;
  juro: string;
  desconto: string;
  multa: string;
  // OS de origem (faturamento da OS); nula na venda avulsa.
  numOdS?: number | null;
}

export interface DadosBaixa {
  dtBaixa: string;
  multa: string;
  desconto: string;
  valorBaixa: string;
}

// Linha da listagem: a conta acrescida do nome do cliente e da descrição da forma de
// pagamento (LEFT JOIN), exibidos ao lado dos códigos nas tabelas do Frontend.
export interface ContaAReceberListagem extends ContasAReceber {
  cliente: string | null;
  formaDePag: string | null;
}

export class ContasReceberRepository {
  // `numOdS` filtra as contas geradas pelo faturamento de uma OS (peças e serviços juntos).
  async List(
    limit: number,
    afterCursor?: ContaAReceberId,
    numOdS?: number,
    transaction?: postgres.TransactionSql
  ): Promise<ContaAReceberListagem[]> {
    const client = transaction ?? sql;

    return client<ContaAReceberListagem[]>`
            SELECT conta.*,
                   parceiro."cliente",
                   forma."formaDePag"
            FROM   "ContasAReceber" conta
            LEFT   JOIN "Clientes" parceiro
                   ON parceiro."codCliente" = conta."codCliente"
            LEFT   JOIN "FormaDePagamento" forma
                   ON forma."codFormaDePag" = conta."codFormaDePag"
            WHERE  TRUE
            ${numOdS ? client`AND conta."numOdS" = ${numOdS}` : client``}
            ${
              afterCursor
                ? client`
                        AND ( conta."numero", conta."modelo", conta."serie", conta."codCliente", conta."parcela" ) >
                            ( ${afterCursor.numero}, ${afterCursor.modelo}, ${afterCursor.serie}, ${afterCursor.codCliente}, ${afterCursor.parcela} )
                      `
                : client``
            }
            ORDER BY conta."numero", conta."modelo", conta."serie", conta."codCliente", conta."parcela"
            LIMIT  ${limit}
        `;
  }

  // Parcelas ativas ainda sem baixa geradas pelo faturamento da OS (bloqueiam a entrega).
  async ContarEmAbertoPorOS(
    numOdS: number,
    transaction?: postgres.TransactionSql
  ): Promise<number> {
    const client = transaction ?? sql;
    const [row] = await client<{ total: number }[]>`
            SELECT COUNT(*)::int AS "total"
            FROM   "ContasAReceber"
            WHERE  "numOdS" = ${numOdS} AND "isActive" = true AND "dtBaixa" IS NULL
        `;

    return row.total;
  }

  async FindById(
    id: ContaAReceberId,
    transaction?: postgres.TransactionSql
  ): Promise<ContasAReceber | null> {
    const client = transaction ?? sql;
    const [row] = await client<ContasAReceber[]>`
            SELECT *
            FROM   "ContasAReceber"
            WHERE  "numero"  = ${id.numero}
            AND    "modelo"  = ${id.modelo}
            AND    "serie"   = ${id.serie}
            AND    "codCliente" = ${id.codCliente}
            AND    "parcela" = ${id.parcela}
        `;

    return row ?? null;
  }

  async ExisteDocumento(
    chave: ChaveContaAReceber,
    transaction?: postgres.TransactionSql
  ): Promise<boolean> {
    const client = transaction ?? sql;
    const [row] = await client`
            SELECT 1
            FROM   "ContasAReceber"
            WHERE  "numero" = ${chave.numero}
            AND    "modelo" = ${chave.modelo}
            AND    "serie"  = ${chave.serie}
            AND    "codCliente" = ${chave.codCliente}
            AND    "parcela" = ${chave.parcela}
            LIMIT  1
        `;

    return row !== undefined;
  }

  async Create(
    conta: CreateContaAReceberInput,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<ContasAReceber> {
    const client = transaction ?? sql;
    const [row] = await client<ContasAReceber[]>`
            INSERT INTO "ContasAReceber"
            (
                "numero",
                "modelo",
                "serie",
                "parcela",
                "codCliente",
                "codFormaDePag",
                "dtVencimento",
                "valor",
                "juro",
                "desconto",
                "multa",
                "numOdS",
                "codUser"
            )
            VALUES
            (
                ${conta.numero},
                ${conta.modelo},
                ${conta.serie},
                ${conta.parcela},
                ${conta.codCliente},
                ${conta.codFormaDePag},
                ${conta.dtVencimento},
                ${conta.valor ?? null},
                ${conta.juro ?? null},
                ${conta.desconto ?? null},
                ${conta.multa ?? null},
                ${conta.numOdS ?? null},
                ${codUser}
            )
            RETURNING *
        `;

    return row;
  }

  async Cancelar(
    id: ContaAReceberId,
    justificativaCancelamento: string,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<ContasAReceber | null> {
    const client = transaction ?? sql;
    const [row] = await client<ContasAReceber[]>`
            UPDATE "ContasAReceber"
            SET    "justificativaCancelamento" = ${justificativaCancelamento},
                   "isActive"                  = false,
                   "codUser"                   = ${codUser},
                   "dtEdicao"                  = CURRENT_TIMESTAMP
            WHERE  "numero"  = ${id.numero}
            AND    "modelo"  = ${id.modelo}
            AND    "serie"   = ${id.serie}
            AND    "codCliente" = ${id.codCliente}
            AND    "parcela" = ${id.parcela}
            AND    "justificativaCancelamento" IS NULL
            RETURNING *
        `;

    return row ?? null;
  }

  // Só baixa conta ativa e em aberto; devolve null caso contrário.
  async Baixar(
    id: ContaAReceberId,
    baixa: DadosBaixa,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<ContasAReceber | null> {
    const client = transaction ?? sql;
    const [row] = await client<ContasAReceber[]>`
            UPDATE "ContasAReceber"
            SET    "dtBaixa"    = ${baixa.dtBaixa},
                   "multa"      = ${baixa.multa},
                   "desconto"   = ${baixa.desconto},
                   "valorBaixa" = ${baixa.valorBaixa},
                   "codUser"    = ${codUser},
                   "dtEdicao"   = CURRENT_TIMESTAMP
            WHERE  "numero"     = ${id.numero}
            AND    "modelo"     = ${id.modelo}
            AND    "serie"      = ${id.serie}
            AND    "codCliente" = ${id.codCliente}
            AND    "parcela"    = ${id.parcela}
            AND    "isActive"   = true
            AND    "dtBaixa" IS NULL
            RETURNING *
        `;

    return row ?? null;
  }

  // Todas as parcelas não canceladas do documento, travadas até o fim da transação.
  async ListAtivasPorDocumento(
    documento: Omit<ContaAReceberId, 'parcela'>,
    transaction?: postgres.TransactionSql
  ): Promise<ContasAReceber[]> {
    const client = transaction ?? sql;

    return client<ContasAReceber[]>`
            SELECT *
            FROM   "ContasAReceber"
            WHERE  "numero" = ${documento.numero} AND "modelo" = ${documento.modelo}
            AND    "serie" = ${documento.serie} AND "codCliente" = ${documento.codCliente}
            AND    "justificativaCancelamento" IS NULL
            ORDER BY "parcela"
            FOR UPDATE
        `;
  }
}
