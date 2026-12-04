import type postgres from 'postgres';
import sql from '../../lib/db';
import type Vendas from '../../db/types/public/Vendas';
import type VendaProduto from '../../db/types/public/VendaProduto';
import type VendaParcelas from '../../db/types/public/VendaParcelas';
import type { ChaveVenda } from './vendas.schema';

export type VendaId = ChaveVenda;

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

  // O documento de saída é emitido pela empresa: não olha o cliente nem `isActive`
  // (a venda cancelada continua ocupando o número).
  async ExisteDocumento(chave: VendaId, transaction?: postgres.TransactionSql): Promise<boolean> {
    const client = transaction ?? sql;
    const [row] = await client`
            SELECT 1
            FROM   "Vendas"
            WHERE  "modelo" = ${chave.modelo}
            AND    "serie"  = ${chave.serie}
            AND    "numero" = ${chave.numero}
            LIMIT  1
        `;

    return row !== undefined;
  }
}
