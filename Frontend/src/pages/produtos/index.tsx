import { useEffect, useState } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  flexRender,
  createColumnHelper,
  type PaginationState,
} from '@tanstack/react-table';
import { useTabelaOrdenada, getSortedRowModelInativosAoFinal } from '../../hooks/tabela';
import { formatarData, formatarCusto } from '../../utils/formatters';
import { produtosService, type Produto } from '../../services/produtos';
import { produtoCategoriasService } from '../../services/produtoCategorias';
import {
  Toolbar, GrupoBotoes, Botao, InputBusca,
  TabelaWrapper, Tabela, RodapeTabela, Paginacao, PaginacaoInfo, Alerta,
} from './style';
import ProdutoForm from './ProdutoForm';
import { InfoBlock } from '../../components/tabela/style';
import { classeAlinhamento } from '../../components/tabela/colunas';

const columnHelper = createColumnHelper < Produto >();

export default function ProdutosPage ()
{
  'use no memo';
  const [ dados, setDados ]       = useState < Produto[] > ([]);
  // Produto ↔ Categoria é N:N: os nomes por produto vêm da associativa, não do produto
  const [ categoriasPorProduto, setCategoriasPorProduto ] = useState < Record < number, string[] > > ( {} );
  const [ editando, setEditando ] = useState < Partial < Produto > | null > ( null );
  const [ erro, setErro ]         = useState ( '' );
  const { sorting, setSorting }   = useTabelaOrdenada ( 'produto' );
  const [ globalFilter, setGlobalFilter ] = useState ( '' );
  const [ pagination, setPagination ]     = useState < PaginationState > ( { pageIndex: 0, pageSize: 25 } );

  const carregar = () =>
    Promise.all( [
      produtosService.listar ( {  } ),
      produtoCategoriasService.listar ( undefined, { limit: 100 } ),
    ] )
      .then ( ( [ produtos, vinculos ] ) =>
      {
        const agrupadas: Record < number, string[] > = {};

        vinculos.forEach ( ( vinculo ) =>
        {
          agrupadas [ vinculo.codProduto ] = [
            ...( agrupadas [ vinculo.codProduto ] ?? [] ),
            vinculo.categoria,
          ];
        } );

        setDados ( produtos );
        setCategoriasPorProduto ( agrupadas );
      } )
      .catch ( ( err: Error ) => setErro ( err.message ) );

  useEffect ( () => { carregar(); }, [ ] );

  const excluir = async ( id: number ) =>
  {
    if ( !confirm ( 'Confirma a exclusão deste produto?' ) )
    {
      return;
    }
    setErro ( '' );

    try
    {
      await produtosService.remover ( id );

      carregar();
    }
    catch ( err )
    {
      setErro ( ( err as Error ).message );
    }
  };

  const columns = [
    columnHelper.accessor ( 'codProd', { meta: { numerico: true }, header: 'Código' } ), 
    columnHelper.accessor ( 'produto', {
        header: 'Produto',
        cell: ( info ) => (
          <InfoBlock>
            { info.getValue() }
          </InfoBlock>
        ),
      } 
    ),
    columnHelper.accessor (
      'undProduto',
      { header: 'Unidade', cell: ( info ) => info.getValue() ?? '—' }
    ),
    columnHelper.accessor (
      'estoque',
      { meta: { numerico: true }, header: 'Estoque', cell: ( info ) => ( info.getValue() ?? '—' ) }
    ),
    columnHelper.accessor (
      ( row ) => ( categoriasPorProduto [ row.codProd ] ?? [] ).join ( ', ' ),
      {
        id:     'categorias',
        header: 'Categorias',
        cell:   ( info ) => ( 
          <InfoBlock> 
            {info.getValue() || '—'} 
          </InfoBlock> 
        ),
      }
    ),
    columnHelper.accessor (
      'pesoBruto',
      { meta: { numerico: true }, header: 'Peso bruto (kg)', cell: ( info ) => info.getValue() != null ? parseFloat ( info.getValue()! ).toFixed ( 3 ) : '—' }
    ),
    columnHelper.accessor (
      'pesoLiq',
      { meta: { numerico: true }, header: 'Peso líquido (kg)', cell: ( info ) => info.getValue() != null ? parseFloat ( info.getValue()! ).toFixed ( 3 ) : '—' }
    ),
    columnHelper.accessor (
      'custoProd',
      { meta: { numerico: true }, header: 'Custo (R$)', cell: ( info ) => info.getValue() != null ? formatarCusto ( info.getValue()! ) : '—' }
    ),
    columnHelper.accessor (
      'custoMedioProd',
      { meta: { numerico: true }, header: 'Custo médio (R$)', cell: ( info ) => formatarCusto ( info.getValue() ) }
    ),
    columnHelper.accessor (
      'precoVenda',
      { meta: { numerico: true }, header: 'Preço de venda (R$)', cell: ( info ) => info.getValue() != null ? parseFloat ( info.getValue()! ).toFixed ( 2 ) : '—' }
    ),
    columnHelper.accessor (
      'dtCriacao',
      { header: 'Criação', cell: ( info ) => <InfoBlock>{ formatarData ( info.getValue() ) }</InfoBlock> }
    ),
    columnHelper.accessor (
      'dtEdicao',
      { header: 'Edição', cell: ( info ) => <InfoBlock>{ formatarData ( info.getValue() ) }</InfoBlock> }
    ),
    columnHelper.accessor ( 
      'codUser', 
      { meta: { numerico: true }, header: 'Código Usuário', cell: ( info ) => info.getValue() ?? '-' } 
    ),
    columnHelper.accessor ( 
      'isActive', 
      { header: 'Status' } 
    ),
    columnHelper.display ( {
      id:     'acoes',
      header: 'Ações',
      cell: ( { row } ) => (
        <GrupoBotoes>
          <Botao
            $variante="secundario"
            onClick={ ( evento ) => { evento.stopPropagation(); setEditando ( row.original ); } }
          >
            Editar
          </Botao>
          <Botao
            $variante="perigo"
            onClick={ ( evento ) => { evento.stopPropagation(); excluir ( row.original.codProd ); } }
          >
            Excluir
          </Botao>
        </GrupoBotoes>
      ),
    } ),
  ];

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable (
    {
      data:     dados,
      columns,
      state:    { sorting, globalFilter, pagination },
      onSortingChange:      setSorting,
      onGlobalFilterChange: setGlobalFilter,
      onPaginationChange:   setPagination,
      getCoreRowModel:       getCoreRowModel ( ),
      getSortedRowModel:     getSortedRowModelInativosAoFinal ( ),
      getFilteredRowModel:   getFilteredRowModel ( ),
      getPaginationRowModel: getPaginationRowModel ( ),
    }
  );

  return (
    <section>
      <Toolbar>
        <h2>Produtos</h2>

        <Botao onClick={ () => setEditando ( {} ) }>
          Novo Produto
        </Botao>
      </Toolbar>

      <InputBusca
        placeholder="Buscar produtos…"
        value={ globalFilter }
        onChange={ ( evento ) => setGlobalFilter ( evento.target.value ) }
      />

      { erro && <Alerta role="alert">{ erro }</Alerta> }

      <TabelaWrapper>
        <Tabela>
          <thead>
            { 
              table.getHeaderGroups().map ( ( headerGroup ) => (
                <tr 
                  key={ headerGroup.id }
                >
                  { 
                    headerGroup.headers.map ( ( header ) => (
                      <th 
                        key={ header.id } className={ classeAlinhamento ( header.column ) } 
                        onClick={ header.column.getToggleSortingHandler() }
                      >
                        { flexRender ( header.column.columnDef.header, header.getContext() ) }
                        { header.column.getIsSorted() === 'asc' ? ' ↑' : header.column.getIsSorted() === 'desc' ? ' ↓' : '' }
                      </th>
                    ))
                  }
                </tr>
              ))
            }
          </thead>
          <tbody>
            { table.getRowModel().rows.map ( ( row ) => (
              <tr
                key={ row.id }
              >
                { 
                  row.getVisibleCells().map ( ( cell ) => (
                    <td 
                      key={ cell.id } className={ classeAlinhamento ( cell.column ) }
                    >
                      { flexRender ( cell.column.columnDef.cell, cell.getContext() ) }
                    </td>
                  ))
                }
              </tr>
            ))}
          </tbody>
        </Tabela>
      </TabelaWrapper>

      <RodapeTabela>
        <Paginacao>
          <GrupoBotoes>
            <Botao
              $variante="secundario"
              onClick={ () => table.previousPage() }
              disabled={ !table.getCanPreviousPage() }
            >
              ← Anterior
            </Botao>
            <PaginacaoInfo>
              Página { table.getState().pagination.pageIndex + 1 } de { table.getPageCount() } · { table.getFilteredRowModel().rows.length } itens
            </PaginacaoInfo>
            <Botao
              $variante="secundario"
              onClick={ () => table.nextPage() }
              disabled={ !table.getCanNextPage() }
            >
              Próxima →
            </Botao>
          </GrupoBotoes>
        </Paginacao>
      </RodapeTabela>

      { editando !== null && (
        <ProdutoForm
          inicial={ editando }
          onSalvo={ () =>
          {
            setEditando ( null );
            carregar();
          }}
          onCancelar={ () => setEditando ( null ) }
        />
      )}
    </section>
  );
}
