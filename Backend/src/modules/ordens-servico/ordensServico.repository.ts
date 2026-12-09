import type postgres from 'postgres';
import sql from '../../lib/db';
import type OrdemDeServicos from '../../db/types/public/OrdemDeServicos';

export type CreateOrdemServicoRow = {
  codCliente: number;
  atendente: string;
  acessorio?: string | null;
  defeito: string;
  obsBalcao?: string | null;
  tipoOdS: string;
  solicitante?: string | null;
  codAparelho: number;
};

export type RegistrarDiagnosticoRow = {
  historicoManutencao?: string | null;
};

// Chave de uma venda gerada pelo faturamento da OS.
interface ChaveVendaOS {
  numero: string;
  modelo: string;
  serie: string;
  codCliente: number;
}

// Linha da listagem: a OS acrescida do nome do cliente e do aparelho (LEFT JOIN),
// exibidos ao lado dos códigos nas tabelas do Frontend. O nome do aparelho sai como
// "nomeAparelho" porque, no detalhe (FindOrdemServico), "aparelho" é o objeto completo.
export interface OrdemServicoListagem extends OrdemDeServicos {
  cliente: string | null;
  nomeAparelho: string | null;
  // Vendas ativas do faturamento (chave, ou null) e parcelas ainda sem baixa — a listagem
  // mostra "Consultar NF-e"/"Consultar NFS-e" e só libera a entrega com tudo recebido.
  vendaPecas: ChaveVendaOS | null;
  vendaServicos: ChaveVendaOS | null;
  parcelasEmAberto: number;
}

export class OrdensServicoRepository {
  async List(
    limit: number,
    afterId = 0,
    codCliente?: number,
    transaction?: postgres.TransactionSql
  ): Promise<OrdemServicoListagem[]> {
    const client = transaction ?? sql;

    return client<OrdemServicoListagem[]>`
            SELECT ordem.*,
                   cliente."cliente",
                   aparelho."aparelho" AS "nomeAparelho",
                   ${this.VendaDoGrupo(client, false)} AS "vendaPecas",
                   ${this.VendaDoGrupo(client, true)} AS "vendaServicos",
                   ( SELECT COUNT(*)::int
                     FROM   "ContasAReceber" conta
                     WHERE  conta."numOdS" = ordem."numOdS"
                     AND    conta."isActive" = true AND conta."dtBaixa" IS NULL
                   ) AS "parcelasEmAberto"
            FROM   "OrdemDeServicos" ordem
            LEFT   JOIN "Clientes" cliente
                   ON cliente."codCliente" = ordem."codCliente"
            LEFT   JOIN "Aparelhos" aparelho
                   ON aparelho."codAparelho" = ordem."codAparelho"
            WHERE  ordem."numOdS" > ${afterId}
            ${codCliente ? client`AND ordem."codCliente" = ${codCliente}` : client``}
            ORDER BY ordem."numOdS"
            LIMIT  ${limit}
        `;
  }

  // Chave da venda ativa da OS de um grupo: serviços (com VendaServico) ou peças (sem).
  private VendaDoGrupo(client: postgres.Sql | postgres.TransactionSql, servicos: boolean) {
    return client`
            ( SELECT json_build_object( 'numero', venda."numero", 'modelo', venda."modelo",
                                        'serie', venda."serie", 'codCliente', venda."codCliente" )
              FROM   "Vendas" venda
              WHERE  venda."numOdS" = ordem."numOdS" AND venda."isActive" = true
              AND    ${servicos ? client`` : client`NOT`} EXISTS (
                       SELECT 1 FROM "VendaServico" item
                       WHERE  item."numero" = venda."numero" AND item."modelo" = venda."modelo"
                       AND    item."serie" = venda."serie" AND item."codCliente" = venda."codCliente" )
              LIMIT  1 )
        `;
  }

  async FindById(
    numOdS: number,
    transaction?: postgres.TransactionSql
  ): Promise<OrdemDeServicos | null> {
    const client = transaction ?? sql;
    const [row] = await client<OrdemDeServicos[]>`
            SELECT *
            FROM "OrdemDeServicos"
            WHERE "numOdS" = ${numOdS}
        `;

    return row ?? null;
  }

  async Create(
    os: CreateOrdemServicoRow,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<OrdemDeServicos> {
    const client = transaction ?? sql;
    const [row] = await client<OrdemDeServicos[]>`
            INSERT INTO "OrdemDeServicos"
            (
                "codCliente",
                "atendente",
                "acessorio",
                "defeito",
                "obsBalcao",
                "tipoOdS",
                "solicitante",
                "codAparelho",
                "codUser"
            )
            VALUES
            (
                ${os.codCliente},
                ${os.atendente},
                ${os.acessorio ?? null},
                ${os.defeito},
                ${os.obsBalcao ?? null},
                ${os.tipoOdS},
                ${os.solicitante ?? null},
                ${os.codAparelho},
                ${codUser}
            )
            RETURNING *
        `;

    return row;
  }

  async VincularEquipamento(
    numOdS: number,
    codEquipamento: number,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<OrdemDeServicos | null> {
    const client = transaction ?? sql;
    const [row] = await client<OrdemDeServicos[]>`
            UPDATE "OrdemDeServicos"
            SET "codEquipamento" = ${codEquipamento},
                "codUser"        = ${codUser},
                "dtEdicao"       = CURRENT_TIMESTAMP
            WHERE "numOdS" = ${numOdS}
            AND "isActive" = true
            RETURNING *
        `;

    return row ?? null;
  }

  async RegistrarDiagnostico(
    numOdS: number,
    dados: RegistrarDiagnosticoRow,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<OrdemDeServicos | null> {
    const client = transaction ?? sql;
    const [row] = await client<OrdemDeServicos[]>`
            UPDATE "OrdemDeServicos"
            SET "historicoManutencao" = ${dados.historicoManutencao ?? null},
                "dtAtendimento"       = COALESCE ( "dtAtendimento", CURRENT_TIMESTAMP ),
                "codUser"             = ${codUser},
                "dtEdicao"            = CURRENT_TIMESTAMP
            WHERE "numOdS"   = ${numOdS}
            AND "isActive"   = true
            RETURNING *
        `;

    return row ?? null;
  }

  // Grava as observações técnicas finais e marca a execução: `dtExecucao` recebe a data da
  // primeira vez e não muda nas seguintes. Com ela preenchida o diagnóstico fica fechado.
  async RegistrarExecucao(
    numOdS: number,
    obsTecnica: string | null | undefined,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<OrdemDeServicos | null> {
    const client = transaction ?? sql;
    const [row] = await client<OrdemDeServicos[]>`
            UPDATE "OrdemDeServicos"
            SET "obsTecnica" = ${obsTecnica ?? null},
                "dtExecucao" = COALESCE ( "dtExecucao", CURRENT_TIMESTAMP ),
                "codUser"    = ${codUser},
                "dtEdicao"   = CURRENT_TIMESTAMP
            WHERE "numOdS"   = ${numOdS}
            AND "isActive"   = true
            RETURNING *
        `;

    return row ?? null;
  }

  async AtualizarSituacao(
    numOdS: number,
    situacao: string,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<OrdemDeServicos | null> {
    const client = transaction ?? sql;
    const [row] = await client<OrdemDeServicos[]>`
            UPDATE "OrdemDeServicos"
            SET "situacao"  = ${situacao},
                "codUser"   = ${codUser},
                "dtEdicao"  = CURRENT_TIMESTAMP
            WHERE "numOdS"  = ${numOdS}
            AND "isActive"  = true
            RETURNING *
        `;

    return row ?? null;
  }

  // Entrega da OS concluída: quem retirou o equipamento e a situação final.
  async RegistrarEntrega(
    numOdS: number,
    entreguePara: string,
    situacao: string,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<OrdemDeServicos | null> {
    const client = transaction ?? sql;
    const [row] = await client<OrdemDeServicos[]>`
            UPDATE "OrdemDeServicos"
            SET "entreguePara" = ${entreguePara},
                "situacao"     = ${situacao},
                "codUser"      = ${codUser},
                "dtEdicao"     = CURRENT_TIMESTAMP
            WHERE "numOdS"     = ${numOdS}
            AND "isActive"     = true
            RETURNING *
        `;

    return row ?? null;
  }

  // Cancelamento = soft delete com justificativa e situação final; a OS segue visível.
  async Cancelar(
    numOdS: number,
    justificativaCancelamento: string,
    situacao: string,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<OrdemDeServicos | null> {
    const client = transaction ?? sql;
    const [row] = await client<OrdemDeServicos[]>`
            UPDATE "OrdemDeServicos"
            SET "justificativaCancelamento" = ${justificativaCancelamento},
                "situacao"  = ${situacao},
                "isActive"  = false,
                "codUser"   = ${codUser},
                "dtEdicao"  = CURRENT_TIMESTAMP
            WHERE "numOdS"  = ${numOdS}
            AND "isActive"  = true
            RETURNING *
        `;

    return row ?? null;
  }

  // Venda ativa gerada pelo faturamento: a OS não pode ser excluída, só cancelada.
  async TemVendaAtiva(numOdS: number, transaction?: postgres.TransactionSql): Promise<boolean> {
    const client = transaction ?? sql;
    const [row] = await client`
            SELECT 1 FROM "Vendas" WHERE "numOdS" = ${numOdS} AND "isActive" = true LIMIT 1
        `;

    return row !== undefined;
  }

  async Delete(
    numOdS: number,
    codUser: number,
    transaction?: postgres.TransactionSql
  ): Promise<{ numOdS: number } | null> {
    const client = transaction ?? sql;
    const [row] = await client<{ numOdS: number }[]>`
            UPDATE "OrdemDeServicos"
            SET "isActive"  = false,
                "codUser"   = ${codUser},
                "dtEdicao"  = CURRENT_TIMESTAMP
            WHERE "numOdS"  = ${numOdS}
            AND "isActive"  = true
            RETURNING "numOdS"
        `;

    return row ?? null;
  }
}
