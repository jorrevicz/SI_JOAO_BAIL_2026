import type postgres from 'postgres';
import sql from '../../lib/db';
import type NFeSaidas from '../../db/types/public/NFeSaidas';
import type { VendaId } from '../vendas/vendas.repository';
import type {
  CabecalhoNotaFiscalGravacao,
  ItemNotaFiscalGravacao,
} from './notasFiscais.repository';

// NF-e de saída: gerada com o lançamento da venda, com as mesmas chaves dela.
export class NotasFiscaisSaidaRepository {
  async FindByVenda(id: VendaId, transaction?: postgres.TransactionSql): Promise<NFeSaidas | null> {
    const client = transaction ?? sql;
    const [row] = await client<NFeSaidas[]>`
            SELECT *
            FROM   "NFeSaidas"
            WHERE  "modelo"     = ${id.modelo}
            AND    "numero"     = ${id.numero}
            AND    "serie"      = ${id.serie}
            AND    "codCliente" = ${id.codCliente}
        `;

    return row ?? null;
  }

  async Create(
    id: VendaId,
    nota: CabecalhoNotaFiscalGravacao,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<void> {
    const client = transaction ?? sql;
    await client`
            INSERT INTO "NFeSaidas"
              ( "modelo", "numero", "serie", "codCliente", "dhEmiNfe", "dhSaiNfe",
                "fretePorConta", "infoCompl", "codUser" )
            VALUES
              ( ${id.modelo}, ${id.numero}, ${id.serie}, ${id.codCliente}, ${nota.dhEmiNfe},
                ${nota.dhSaiNfe}, ${nota.fretePorConta}, ${nota.infoCompl}, ${codUser} )
        `;
  }

  async CreateItem(
    id: VendaId,
    item: ItemNotaFiscalGravacao,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<void> {
    const client = transaction ?? sql;
    await client`
            INSERT INTO "ProdutoNfeSaidas"
              ( "modelo", "numero", "serie", "codCliente", "codProduto", "prodQtdNfe",
                "prodVlrUnNfe", "prodVlrDescNfe", "codUser" )
            VALUES
              ( ${id.modelo}, ${id.numero}, ${id.serie}, ${id.codCliente}, ${item.codProduto},
                ${item.quantidade}, ${item.valorUnitario}, ${item.desconto}, ${codUser} )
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
            UPDATE "NFeSaidas"
            SET    "justificativaCancelamento" = ${justificativaCancelamento},
                   "isActive" = false, "codUser" = ${codUser}, "dtEdicao" = CURRENT_TIMESTAMP
            WHERE  "modelo" = ${id.modelo} AND "numero" = ${id.numero}
            AND    "serie" = ${id.serie} AND "codCliente" = ${id.codCliente}
            AND    "isActive" = true
        `;
  }
}
