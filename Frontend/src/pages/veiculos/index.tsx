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
import { formatarData } from '../../utils/formatters';
import { veiculosService, type Veiculo, type VeiculoListagem } from '../../services/veiculos';
import {
  Toolbar, GrupoBotoes, Botao, InputBusca,
  TabelaWrapper, Tabela, RodapeTabela, Paginacao, PaginacaoInfo, Alerta, 
} from './style';
import { VeiculoForm } from './VeiculoForm';
import { InfoBlock } from '../../components/tabela/style';
import { classeAlinhamento } from '../../components/tabela/colunas';

const columnHelper = createColumnHelper < VeiculoListagem >();

export default function VeiculosPage ()
{
  'use no memo';
  const [ dados, setDados ]       = useState < VeiculoListagem[] > ([]);
  const [ editando, setEditando ] = useState < Partial < Veiculo > | null > ( null );
  const [ erro, setErro ]         = useState ( '' );
  const { sorting, setSorting }   = useTabelaOrdenada ( 'placaVeiculo' );
  const [ globalFilter, setGlobalFilter ] = useState ( '' );
  const [ pagination, setPagination ]     = useState < PaginationState > ( { pageIndex: 0, pageSize: 25 } );

  const carregar = () =>
    veiculosService.listar ( )
      .then ( setDados )
      .catch ( ( err: Error ) => setErro ( err.message ) );

  useEffect ( () => { carregar(); }, [ ] );

  const excluir = async ( id: number ) =>
  {
    if ( !confirm ( 'Confirma a exclusão deste veículo?' ) )
    {
      return;
    }
    setErro ( '' );

    try
    {
      await veiculosService.remover ( id );

      carregar();
    }
    catch ( err )
    {
      setErro ( ( err as Error ).message );
    }
  };

  const columns = [
    columnHelper.accessor ( 'codVeiculo', { meta: { numerico: true }, header: 'Código' } ),
    columnHelper.accessor ( 'placaVeiculo', { header: 'Placa' } ),
    columnHelper.accessor ( 'codEstado', { meta: { numerico: true }, header: 'Código Estado', cell: ( info ) => info.getValue() ?? '—' } ),
    columnHelper.accessor ( 'estado', { header: 'Estado', cell: ( info ) => <InfoBlock title={ info.getValue() ?? undefined }>{ info.getValue() ?? '—' }</InfoBlock> } ),
    columnHelper.accessor ( 'codAntt', { meta: { numerico: true }, header: 'Código ANTT' } ),
    columnHelper.accessor (
      'modeloVeiculo',
      { header: 'Modelo', 
        cell: ( info ) => (
          <InfoBlock>
            { info.getValue() ?? '—' }
          </InfoBlock>
        ) 
      }
    ),
    columnHelper.accessor (
      'marca',
      { header: 'Marca', cell: ( info ) => info.getValue() ?? '—' }
    ),
    columnHelper.accessor (
      'placaMercoSul',
      { header: 'Placa Mercosul', cell: ( info ) => info.getValue() ?? '—' }
    ),
    columnHelper.accessor (
      'dtCriacao',
      { header: 'Criação', cell: ( info ) => <InfoBlock>{ formatarData ( info.getValue() ) }</InfoBlock> }
    ),
    columnHelper.accessor (
          'dtEdicao',
          { header: 'Edição', cell: ( info ) => <InfoBlock>{ formatarData ( info.getValue() ) }</InfoBlock> }
    ),
    columnHelper.accessor ( 'codUser', { meta: { numerico: true }, header: 'Código Usuário', cell: ( info ) => info.getValue() ?? '-' } ),
    columnHelper.accessor ( 'isActive', { header: 'Status' } ),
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
            onClick={ ( evento ) => { evento.stopPropagation(); excluir ( row.original.codVeiculo ); } }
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
        <h2>Veículos</h2>
        <Botao onClick={ () => setEditando ( {} ) }>Novo Veículo</Botao>
      </Toolbar>
      
      <InputBusca
        placeholder="Buscar veículos…"
        value={ globalFilter }
        onChange={ ( evento ) => setGlobalFilter ( evento.target.value ) }
      />

      { erro && <Alerta role="alert">{ erro }</Alerta> }

      <TabelaWrapper>
        <Tabela>
          <thead>
            { table.getHeaderGroups().map ( ( headerGroup ) => (
              <tr key={ headerGroup.id }>
                { headerGroup.headers.map ( ( header ) => (
                  <th key={ header.id } className={ classeAlinhamento ( header.column ) } onClick={ header.column.getToggleSortingHandler() }>
                    { flexRender ( header.column.columnDef.header, header.getContext() ) }
                    { header.column.getIsSorted() === 'asc' ? ' ↑' : header.column.getIsSorted() === 'desc' ? ' ↓' : '' }
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            { 
              table.getRowModel().rows.map ( ( row ) => (
                <tr
                  key={ row.id }
                >
                  { 
                    row.getVisibleCells().map ( ( cell ) => (
                      <td 
                        key={ cell.id } className={ classeAlinhamento ( cell.column ) }
                      >
                        { 
                          flexRender ( cell.column.columnDef.cell, cell.getContext() ) 
                        }
                      </td>
                    ))
                  }
                </tr>
              ))
            }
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
        <VeiculoForm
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
