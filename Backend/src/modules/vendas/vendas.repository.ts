import type postgres from 'postgres';
import sql from '../../lib/db';
import type Vendas from '../../db/types/public/Vendas';
import type VendaProduto from '../../db/types/public/VendaProduto';
import type VendaParcelas from '../../db/types/public/VendaParcelas';
import type { CreateVendaInput } from './vendas.schema';
import type { ParcelaCompraInput } from '../compras/compras.schema';

// Chave natural da venda: o documento (número, modelo, série) mais o cliente.
export interface VendaId {
  numero: string;
  modelo: string;
  serie: string;
  codCliente: number;
}

export type CabecalhoVenda = VendaId &
  Pick<
    CreateVendaInput,
    'codTransp' | 'codCondDePag' | 'dtEmissao' | 'dtSaida' | 'frete' | 'seguro' | 'despesas'
  >;

export interface ItemVendaGravacao {
  codProduto: number;
  quantidade: number;
  valorUnitario: string;
  desconto: string;
  unidade: string;
}

export interface FiltrosVenda {
  codCliente?: number;
}

// Venda com as descrições das FKs, exibidas ao lado dos códigos no Frontend.
export interface VendaResumo extends Vendas {
  cliente: string;
  transportadora: string | null;
  condicaoPagamento: string | null;
}

export interface VendaItem extends VendaProduto {
  produto: string;
}

export interface VendaParcela extends VendaParcelas {
  formaDePag: string;
}

export class VendasRepository {
  // SELECT comum à listagem e à consulta pela chave.
  private SelecionarVendas(client: postgres.Sql | postgres.TransactionSql) {
    return client`
            SELECT venda.*,
                   cliente."cliente",
                   transportadora."transportadora",
                   condicao."descricao" AS "condicaoPagamento"
            FROM   "Vendas" venda
            INNER JOIN "Clientes" cliente
                    ON cliente."codCliente" = venda."codCliente"
            LEFT  JOIN "Transportadoras" transportadora
                    ON transportadora."codTransp" = venda."codTransp"
            LEFT  JOIN "CondicaoDePagamento" condicao
                    ON condicao."codCondDePag" = venda."codCondDePag"
        `;
  }

  // Canceladas (inativas) também são listadas, como em Compras.
  async List(
    limit: number,
    afterCursor?: VendaId,
    filtros: FiltrosVenda = {},
    transaction?: postgres.TransactionSql
  ): Promise<VendaResumo[]> {
    const client = transaction ?? sql;

    return client<VendaResumo[]>`
            ${this.SelecionarVendas(client)}
            WHERE  TRUE
            ${filtros.codCliente ? client`AND venda."codCliente" = ${filtros.codCliente}` : client``}
            ${
              afterCursor
                ? client`
                        AND ( venda."numero", venda."modelo", venda."serie", venda."codCliente" ) >
                            ( ${afterCursor.numero}, ${afterCursor.modelo}, ${afterCursor.serie}, ${afterCursor.codCliente} )
                      `
                : client``
            }
            ORDER BY venda."numero", venda."modelo", venda."serie", venda."codCliente"
            LIMIT  ${limit}
        `;
  }

  async FindById(id: VendaId, transaction?: postgres.TransactionSql): Promise<VendaResumo | null> {
    const client = transaction ?? sql;
    const [row] = await client<VendaResumo[]>`
            ${this.SelecionarVendas(client)}
            WHERE  venda."numero"     = ${id.numero}
            AND    venda."modelo"     = ${id.modelo}
            AND    venda."serie"      = ${id.serie}
            AND    venda."codCliente" = ${id.codCliente}
        `;

    return row ?? null;
  }

  async ListItens(id: VendaId, transaction?: postgres.TransactionSql): Promise<VendaItem[]> {
    const client = transaction ?? sql;

    return client<VendaItem[]>`
            SELECT item.*,
                   produto."produto"
            FROM   "VendaProduto" item
            INNER JOIN "Produtos" produto
                    ON produto."codProd" = item."codProduto"
            WHERE  item."numero"     = ${id.numero}
            AND    item."modelo"     = ${id.modelo}
            AND    item."serie"      = ${id.serie}
            AND    item."codCliente" = ${id.codCliente}
            ORDER BY item."dtCriacao", item."codProduto"
        `;
  }

  async ListParcelas(id: VendaId, transaction?: postgres.TransactionSql): Promise<VendaParcela[]> {
    const client = transaction ?? sql;

    return client<VendaParcela[]>`
            SELECT parcela.*,
                   forma."formaDePag"
            FROM   "VendaParcelas" parcela
            INNER JOIN "FormaDePagamento" forma
                    ON forma."codFormaDePag" = parcela."codFormaDePag"
            WHERE  parcela."numero"     = ${id.numero}
            AND    parcela."modelo"     = ${id.modelo}
            AND    parcela."serie"      = ${id.serie}
            AND    parcela."codCliente" = ${id.codCliente}
            ORDER BY parcela."numParcela"
        `;
  }

  // Próximo número do modelo/série. O documento é da empresa: não depende do cliente, e a
  // venda cancelada continua ocupando o número. Contas a Receber de outras origens também
  // contam, para a conta gerada não colidir. O lock vale até o fim da transação e serializa
  // lançamentos simultâneos.
  async ProximoNumero(
    modelo: string,
    serie: string,
    transaction: postgres.TransactionSql
  ): Promise<string> {
    await transaction`SELECT pg_advisory_xact_lock(hashtext(${`venda:${modelo}:${serie}`}))`;

    const [row] = await transaction<{ numero: string }[]>`
            SELECT LPAD((COALESCE(MAX(documento."numero"::int), 0) + 1)::text, 9, '0') AS "numero"
            FROM   (
                     SELECT "numero" FROM "Vendas"
                     WHERE  "modelo" = ${modelo} AND "serie" = ${serie}
                     UNION ALL
                     SELECT "numero" FROM "ContasAReceber"
                     WHERE  "modelo" = ${modelo} AND "serie" = ${serie}
                   ) documento
        `;

    return row.numero;
  }

  async Create(
    venda: CabecalhoVenda,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<void> {
    const client = transaction ?? sql;
    await client`
            INSERT INTO "Vendas"
              ( "numero", "modelo", "serie", "codCliente", "codTransp", "codCondDePag",
                "dtEmissao", "dtSaida", "frete", "seguro", "despesas", "codUser" )
            VALUES
              ( ${venda.numero}, ${venda.modelo}, ${venda.serie}, ${venda.codCliente},
                ${venda.codTransp ?? null}, ${venda.codCondDePag}, ${venda.dtEmissao},
                ${venda.dtSaida ?? null}, ${venda.frete}, ${venda.seguro}, ${venda.despesas},
                ${codUser} )
        `;
  }

  async CreateItem(
    id: VendaId,
    item: ItemVendaGravacao,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<void> {
    const client = transaction ?? sql;
    await client`
            INSERT INTO "VendaProduto"
              ( "numero", "modelo", "serie", "codCliente", "codProduto", "quantidade",
                "valorUnitario", "desconto", "unidade", "codUser" )
            VALUES
              ( ${id.numero}, ${id.modelo}, ${id.serie}, ${id.codCliente}, ${item.codProduto},
                ${item.quantidade}, ${item.valorUnitario}, ${item.desconto}, ${item.unidade},
                ${codUser} )
        `;
  }

  async CreateParcela(
    id: VendaId,
    parcela: ParcelaCompraInput,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<void> {
    const client = transaction ?? sql;
    await client`
            INSERT INTO "VendaParcelas"
              ( "numero", "modelo", "serie", "codCliente", "numParcela", "codFormaDePag",
                "valor", "dtVencimento", "codUser" )
            VALUES
              ( ${id.numero}, ${id.modelo}, ${id.serie}, ${id.codCliente}, ${parcela.numParcela},
                ${parcela.codFormaDePag}, ${parcela.valor}, ${parcela.dtVencimento}, ${codUser} )
        `;
  }

  // Cancelamento = soft delete com justificativa; a venda continua visível nas consultas.
  // Devolve false se ela já estava cancelada.
  async Cancelar(
    id: VendaId,
    justificativaCancelamento: string,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<boolean> {
    const client = transaction ?? sql;
    const linhas = await client`
            UPDATE "Vendas"
            SET    "justificativaCancelamento" = ${justificativaCancelamento},
                   "isActive" = false, "codUser" = ${codUser}, "dtEdicao" = CURRENT_TIMESTAMP
            WHERE  "numero" = ${id.numero} AND "modelo" = ${id.modelo}
            AND    "serie" = ${id.serie} AND "codCliente" = ${id.codCliente}
            AND    "justificativaCancelamento" IS NULL
            RETURNING 1
        `;

    return linhas.length > 0;
  }
}
