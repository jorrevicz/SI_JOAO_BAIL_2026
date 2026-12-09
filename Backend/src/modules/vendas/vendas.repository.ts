import type postgres from 'postgres';
import sql from '../../lib/db';
import type Vendas from '../../db/types/public/Vendas';
import type VendaProduto from '../../db/types/public/VendaProduto';
import type VendaParcelas from '../../db/types/public/VendaParcelas';
import type VendaServico from '../../db/types/public/VendaServico';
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
  > & {
    // OS de origem, quando a venda nasce do faturamento de uma ordem de serviço.
    numOdS?: number | null;
  };

export interface ItemVendaGravacao {
  codProduto: number;
  quantidade: number;
  valorUnitario: string;
  desconto: string;
  unidade: string;
}

export interface ItemServicoVendaGravacao {
  codServico: number;
  quantidade: number;
  valorUnitario: string;
}

export interface FiltrosVenda {
  codCliente?: number;
  numOdS?: number;
}

// Uma venda tem só produtos (NF-e de saída) ou só serviços (NFS-e).
export type TipoVenda = 'produtos' | 'servicos';

// Venda com as descrições das FKs, exibidas ao lado dos códigos no Frontend.
export interface VendaResumo extends Vendas {
  cliente: string;
  transportadora: string | null;
  condicaoPagamento: string | null;
  tipo: TipoVenda;
}

export interface VendaItem extends VendaProduto {
  produto: string;
}

export interface VendaItemServico extends VendaServico {
  servico: string;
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
                   condicao."descricao" AS "condicaoPagamento",
                   CASE WHEN EXISTS (
                          SELECT 1 FROM "VendaServico" servico
                          WHERE  servico."numero" = venda."numero"
                          AND    servico."modelo" = venda."modelo"
                          AND    servico."serie" = venda."serie"
                          AND    servico."codCliente" = venda."codCliente"
                        ) THEN 'servicos' ELSE 'produtos' END AS "tipo"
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
            ${filtros.numOdS ? client`AND venda."numOdS" = ${filtros.numOdS}` : client``}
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

  async ListServicos(
    id: VendaId,
    transaction?: postgres.TransactionSql
  ): Promise<VendaItemServico[]> {
    const client = transaction ?? sql;

    return client<VendaItemServico[]>`
            SELECT item.*,
                   servico."servico"
            FROM   "VendaServico" item
            INNER JOIN "Servicos" servico
                    ON servico."codServico" = item."codServico"
            WHERE  item."numero"     = ${id.numero}
            AND    item."modelo"     = ${id.modelo}
            AND    item."serie"      = ${id.serie}
            AND    item."codCliente" = ${id.codCliente}
            ORDER BY item."dtCriacao", item."codServico"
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

  // O documento é emitido pela empresa: (modelo, série, número) não se repete entre clientes,
  // nem após cancelamento. Uma conta a receber do mesmo cliente com essa chave também a ocupa,
  // pois a venda gera contas com ela.
  async ExisteDocumento(chave: VendaId, transaction?: postgres.TransactionSql): Promise<boolean> {
    const client = transaction ?? sql;
    const [row] = await client`
            SELECT 1
            FROM   "Vendas"
            WHERE  "modelo" = ${chave.modelo} AND "serie" = ${chave.serie}
            AND    "numero" = ${chave.numero}
            UNION ALL
            SELECT 1
            FROM   "ContasAReceber"
            WHERE  "modelo" = ${chave.modelo} AND "serie" = ${chave.serie}
            AND    "numero" = ${chave.numero} AND "codCliente" = ${chave.codCliente}
            LIMIT  1
        `;

    return row !== undefined;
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
                "dtEmissao", "dtSaida", "frete", "seguro", "despesas", "numOdS", "codUser" )
            VALUES
              ( ${venda.numero}, ${venda.modelo}, ${venda.serie}, ${venda.codCliente},
                ${venda.codTransp ?? null}, ${venda.codCondDePag}, ${venda.dtEmissao},
                ${venda.dtSaida ?? null}, ${venda.frete}, ${venda.seguro}, ${venda.despesas},
                ${venda.numOdS ?? null}, ${codUser} )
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

  async CreateServico(
    id: VendaId,
    item: ItemServicoVendaGravacao,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<void> {
    const client = transaction ?? sql;
    await client`
            INSERT INTO "VendaServico"
              ( "numero", "modelo", "serie", "codCliente", "codServico", "quantidade",
                "valorUnitario", "codUser" )
            VALUES
              ( ${id.numero}, ${id.modelo}, ${id.serie}, ${id.codCliente}, ${item.codServico},
                ${item.quantidade}, ${item.valorUnitario}, ${codUser} )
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
