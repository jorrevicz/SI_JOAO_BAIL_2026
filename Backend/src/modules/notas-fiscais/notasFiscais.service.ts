import type postgres from 'postgres';
import { AppError } from '../../shared/errors/AppError';
import { ComprasRepository } from '../compras/compras.repository';
import type { CompraId } from '../compras/compras.repository';
import { NotasFiscaisRepository } from './notasFiscais.repository';
import type { NotaFiscalId, FiltrosNotaFiscal, NotaFiscalItem } from './notasFiscais.repository';
import type { DadosNotaDaCompra } from './notasFiscais.schema';
import { CalcularNotaFiscal } from './notasFiscais.calculo';

type DespesasCompra = { frete: string; seguro: string; despesas: string };

export class NotasFiscaisService
{
    constructor
    (
        private readonly repo:        NotasFiscaisRepository = new NotasFiscaisRepository(),
        private readonly comprasRepo: ComprasRepository      = new ComprasRepository(),
    ) {}

    async ListNotasFiscais ( limit = 50, afterCursor?: NotaFiscalId, filtros: FiltrosNotaFiscal = {} )
    {
        const notas = await this.repo.List ( limit, afterCursor, filtros );

        // O total da nota não é persistido (3FN): sai dos itens e das despesas da compra.
        return Promise.all ( notas.map ( async ( nota ) =>
        (
            { ...nota, vlrTotalNota: this.Calcular ( nota, await this.repo.ListItens ( this.NotaIdDe ( nota ) ) ).vlrTotalNota }
        ) ) );
    }

    /**
     * Consulta da compra lançada: a compra não tem consulta própria — é consultada pela nota.
     * Cabeçalho, itens, totais e as parcelas da compra numa resposta só; o valor de cada
     * item e os totais são calculados a cada leitura (nenhum deles é coluna do banco).
     */
    async FindNotaFiscal ( id: NotaFiscalId )
    {
        const nota = await this.repo.FindById ( id );

        if ( !nota )
        {
            throw new AppError ( 'Nota fiscal não encontrada.', 404 );
        }

        const itens    = await this.repo.ListItens ( id );
        const parcelas = await this.comprasRepo.ListParcelas ( this.CompraIdDe ( id ) );
        const { itens: itensCalculados, ...totais } = this.Calcular ( nota, itens );

        return {
            ...nota,
            ...totais,
            itens: itens.map ( ( item, indice ) => ( { ...item, valorProduto: itensCalculados[ indice ].valorProduto } ) ),
            parcelas,
        };
    }

    /**
     * Gera a NF-e de entrada da compra. Chamado só pelo lançamento da compra
     * (`ComprasService.CreateCompra`), dentro da mesma transação (RNF06), depois de gravados
     * os itens: o cabeçalho recebe as datas de emissão e chegada da compra e o frete por conta
     * e as informações complementares informados no formulário dela; os itens copiam
     * quantidade, valor unitário e desconto da compra. A nota tem as mesmas chaves da compra
     * como chave primária — no máximo uma por compra.
     */
    async GerarNotaDaCompra
    (
        compraId: CompraId,
        dados:    DadosNotaDaCompra,
        codUser:  number,
        transaction?: postgres.TransactionSql
    )
    {
        const id     = this.NotaIdDaCompra ( compraId );
        const compra = await this.comprasRepo.FindById ( compraId, transaction );

        if ( !compra )
        {
            throw new AppError ( 'Compra não encontrada.', 404 );
        }

        if ( compra.justificativaCancelamento !== null )
        {
            throw new AppError ( 'Não é possível gerar nota fiscal de uma compra cancelada.', 409 );
        }

        if ( await this.repo.FindById ( id, transaction ) )
        {
            throw new AppError ( 'Esta compra já possui nota fiscal.', 409 );
        }

        await this.repo.Create
        (
            id,
            {
                dhEmiNfe:      compra.dtEmissao,
                dhSaiNfe:      compra.dtChegada,
                fretePorConta: dados.fretePorConta,
                infoCompl:     dados.infoCompl ?? null,
            },
            codUser,
            transaction
        );

        for ( const item of await this.comprasRepo.ListItens ( compraId, transaction ) )
        {
            await this.repo.CreateItem
            (
                id,
                {
                    codProduto:    item.codProduto,
                    quantidade:    item.quantidade,
                    valorUnitario: item.valorUnitario,
                    desconto:      item.desconto,
                },
                codUser,
                transaction
            );
        }
    }

    /**
     * Cancelamento (soft delete) da nota da compra. Não há cancelamento avulso da nota: ela
     * depende da compra e cai junto com ela — este método é chamado só pelo
     * `ComprasService.CancelarCompra`, dentro da mesma transação (RNF06), e exige que a
     * compra já esteja desativada (409 se ativa). A nota recebe a justificativa da compra.
     * Compra sem nota, ou com a nota já cancelada, não tem o que cancelar (devolve null).
     */
    async CancelarNotaDaCompra
    (
        compraId:                  CompraId,
        justificativaCancelamento: string,
        codUser:                   number,
        transaction?: postgres.TransactionSql
    )
    {
        const compra = await this.comprasRepo.FindById ( compraId, transaction );

        if ( !compra )
        {
            throw new AppError ( 'Compra não encontrada.', 404 );
        }

        if ( compra.isActive )
        {
            throw new AppError ( 'A nota fiscal só pode ser cancelada a partir de uma compra cancelada.', 409 );
        }

        const id   = this.NotaIdDaCompra ( compraId );
        const nota = await this.repo.FindById ( id, transaction );

        if ( !nota || !nota.isActive )
        {
            return null;
        }

        return this.repo.Cancelar ( id, justificativaCancelamento, codUser, transaction );
    }

    private NotaIdDe ( data: NotaFiscalId ): NotaFiscalId
    {
        return { numero: data.numero, modelo: data.modelo, serie: data.serie, codFornecedor: data.codFornecedor };
    }

    // No repositório de compras o fornecedor da chave chama-se `codForn`.
    private NotaIdDaCompra ( compraId: CompraId ): NotaFiscalId
    {
        return { numero: compraId.numero, modelo: compraId.modelo, serie: compraId.serie, codFornecedor: compraId.codForn };
    }

    private CompraIdDe ( data: NotaFiscalId ): CompraId
    {
        return { numero: data.numero, modelo: data.modelo, serie: data.serie, codForn: data.codFornecedor };
    }

    private Calcular
    (
        despesas: DespesasCompra,
        itens:    Pick < NotaFiscalItem, 'codProduto' | 'quantidade' | 'valorUnitario' | 'desconto' >[]
    )
    {
        return CalcularNotaFiscal
        ( {
            frete:    despesas.frete,
            seguro:   despesas.seguro,
            despesas: despesas.despesas,
            itens:    itens.map ( ( item ) =>
            (
                {
                    codProduto:    item.codProduto,
                    quantidade:    item.quantidade,
                    valorUnitario: item.valorUnitario,
                    desconto:      item.desconto,
                }
            ) ),
        } );
    }
}
