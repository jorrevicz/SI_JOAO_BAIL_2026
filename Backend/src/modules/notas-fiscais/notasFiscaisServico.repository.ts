import type postgres from 'postgres';
import sql from '../../lib/db';
import type NFSeSaidas from '../../db/types/public/NFSeSaidas';
import type ServicoNfseSaidas from '../../db/types/public/ServicoNfseSaidas';
import type { VendaId, FiltrosVenda } from '../vendas/vendas.repository';

// NFS-e (nota de serviço): gerada com o lançamento da venda de serviços — o faturamento dos
// serviços da OS —, com as mesmas chaves dela. Não tem frete nem transportadora.
export interface NotaServicoResumo extends NFSeSaidas {
  cliente: string;
  numOdS: number | null;
}

export interface ItemNotaServico extends ServicoNfseSaidas {
  servico: string;
}

export interface CabecalhoNotaServicoGravacao {
  dtEmissao: string;
  infoCompl: string | null;
}

export interface ItemNotaServicoGravacao {
  codServico: number;
  quantidade: number;
  valorUnitario: string;
}

export class NotasFiscaisServicoRepository {
  // Canceladas também são listadas, como as NF-e.
  async List(limit: number, filtros: FiltrosVenda = {}): Promise<NotaServicoResumo[]> {
    return sql<NotaServicoResumo[]>`
            SELECT nota.*, cliente."cliente", venda."numOdS"
            FROM   "NFSeSaidas" nota
            INNER JOIN "Vendas" venda
                    ON venda."numero" = nota."numero" AND venda."modelo" = nota."modelo"
                   AND venda."serie" = nota."serie" AND venda."codCliente" = nota."codCliente"
            INNER JOIN "Clientes" cliente
                    ON cliente."codCliente" = nota."codCliente"
            WHERE  TRUE
            ${filtros.codCliente ? sql`AND nota."codCliente" = ${filtros.codCliente}` : sql``}
            ${filtros.numOdS ? sql`AND venda."numOdS" = ${filtros.numOdS}` : sql``}
            ORDER BY nota."modelo", nota."numero", nota."serie"
            LIMIT  ${limit}
        `;
  }

  async FindByVenda(
    id: VendaId,
    transaction?: postgres.TransactionSql
  ): Promise<NFSeSaidas | null> {
    const client = transaction ?? sql;
    const [row] = await client<NFSeSaidas[]>`
            SELECT *
            FROM   "NFSeSaidas"
            WHERE  "modelo"     = ${id.modelo}
            AND    "numero"     = ${id.numero}
            AND    "serie"      = ${id.serie}
            AND    "codCliente" = ${id.codCliente}
        `;

    return row ?? null;
  }

  async ListItens(id: VendaId, transaction?: postgres.TransactionSql): Promise<ItemNotaServico[]> {
    const client = transaction ?? sql;

    return client<ItemNotaServico[]>`
            SELECT item.*, servico."servico"
            FROM   "ServicoNfseSaidas" item
            INNER JOIN "Servicos" servico ON servico."codServico" = item."codServico"
            WHERE  item."modelo"     = ${id.modelo}
            AND    item."numero"     = ${id.numero}
            AND    item."serie"      = ${id.serie}
            AND    item."codCliente" = ${id.codCliente}
            ORDER BY item."codServico"
        `;
  }

  async Create(
    id: VendaId,
    nota: CabecalhoNotaServicoGravacao,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<void> {
    const client = transaction ?? sql;
    await client`
            INSERT INTO "NFSeSaidas"
              ( "modelo", "numero", "serie", "codCliente", "dtEmissao", "infoCompl", "codUser" )
            VALUES
              ( ${id.modelo}, ${id.numero}, ${id.serie}, ${id.codCliente}, ${nota.dtEmissao},
                ${nota.infoCompl}, ${codUser} )
        `;
  }

  async CreateItem(
    id: VendaId,
    item: ItemNotaServicoGravacao,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<void> {
    const client = transaction ?? sql;
    await client`
            INSERT INTO "ServicoNfseSaidas"
              ( "modelo", "numero", "serie", "codCliente", "codServico", "quantidade",
                "valorUnitario", "codUser" )
            VALUES
              ( ${id.modelo}, ${id.numero}, ${id.serie}, ${id.codCliente}, ${item.codServico},
                ${item.quantidade}, ${item.valorUnitario}, ${codUser} )
        `;
  }

  // Só pelo cancelamento da venda, na mesma transação.
  async Cancelar(
    id: VendaId,
    justificativaCancelamento: string,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<void> {
    const client = transaction ?? sql;
    await client`
            UPDATE "NFSeSaidas"
            SET    "justificativaCancelamento" = ${justificativaCancelamento},
                   "isActive" = false, "codUser" = ${codUser}, "dtEdicao" = CURRENT_TIMESTAMP
            WHERE  "modelo" = ${id.modelo} AND "numero" = ${id.numero}
            AND    "serie" = ${id.serie} AND "codCliente" = ${id.codCliente}
            AND    "isActive" = true
        `;
  }
}
