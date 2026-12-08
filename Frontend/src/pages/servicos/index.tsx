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
import { InfoBlock } from '../../components/tabela/style';
import { servicosService, type Servico } from '../../services/servicos';
import {
  Toolbar,
  GrupoBotoes,
  Botao,
  InputBusca,
  TabelaWrapper,
  Tabela,
  RodapeTabela,
  Paginacao,
  PaginacaoInfo,
  Alerta,
} from './style';
import ServicoForm from './ServicoForm';
import { classeAlinhamento, classeLinha } from '../../components/tabela/colunas';

const columnHelper = createColumnHelper<Servico>();

export default function ServicosPage() {
  'use no memo';
  const [dados, setDados] = useState<Servico[]>([]);
  const [editando, setEditando] = useState<Partial<Servico> | null>(null);
  const [erro, setErro] = useState('');
  const { sorting, setSorting } = useTabelaOrdenada('servico');
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });

  const carregar = () =>
    servicosService
      .listar({ limit: 100 })
      .then(setDados)
      .catch((err: Error) => setErro(err.message));

  useEffect(() => {
    carregar();
  }, []);

  const excluir = async (id: number) => {
    if (!confirm('Confirma a exclusão deste serviço?')) {
      return;
    }
    setErro('');

    try {
      await servicosService.remover(id);
      carregar();
    } catch (err) {
      setErro((err as Error).message);
    }
  };

  const columns = [
    columnHelper.accessor('codServico', { meta: { numerico: true }, header: 'Código' }),
    columnHelper.accessor('servico', {
      header: 'Serviço',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('valor', {
      meta: { numerico: true },
      header: 'Valor (R$)',
      cell: (info) => parseFloat(info.getValue()).toFixed(2),
    }),
    columnHelper.accessor('dtCriacao', {
      header: 'Criação',
      cell: (info) => <InfoBlock>{formatarData(info.getValue())}</InfoBlock>,
    }),
    columnHelper.accessor('dtEdicao', {
      header: 'Edição',
      cell: (info) => <InfoBlock>{formatarData(info.getValue())}</InfoBlock>,
    }),
    columnHelper.accessor('codUser', {
      meta: { numerico: true },
      header: 'Código Usuário',
      cell: (info) => info.getValue() ?? '-',
    }),
    columnHelper.accessor('isActive', { header: 'Status' }),
    columnHelper.display({
      id: 'acoes',
      header: 'Ações',
      cell: ({ row }) => (
        <GrupoBotoes>
          <Botao
            $variante="secundario"
            onClick={(evento) => {
              evento.stopPropagation();
              setEditando(row.original);
            }}
          >
            Editar
          </Botao>
          {row.original.isActive && (
            <Botao
              $variante="perigo"
              onClick={(evento) => {
                evento.stopPropagation();
                excluir(row.original.codServico);
              }}
            >
              Excluir
            </Botao>
          )}
        </GrupoBotoes>
      ),
    }),
  ];

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: dados,
    columns,
    state: { sorting, globalFilter, pagination },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModelInativosAoFinal(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <section>
      <Toolbar>
        <h2>Serviços</h2>
        <Botao onClick={() => setEditando({})}>Novo Serviço</Botao>
      </Toolbar>

      <InputBusca
        placeholder="Buscar serviços…"
        value={globalFilter}
        onChange={(evento) => setGlobalFilter(evento.target.value)}
      />

      {erro && <Alerta role="alert">{erro}</Alerta>}

      <TabelaWrapper>
        <Tabela>
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className={classeAlinhamento(header.column)}
                    onClick={header.column.getToggleSortingHandler()}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                    {header.column.getIsSorted() === 'asc'
                      ? ' ↑'
                      : header.column.getIsSorted() === 'desc'
                        ? ' ↓'
                        : ''}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr className={classeLinha(row.original)} key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className={classeAlinhamento(cell.column)}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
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
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              ← Anterior
            </Botao>
            <PaginacaoInfo>
              Página {table.getState().pagination.pageIndex + 1} de {table.getPageCount()} ·{' '}
              {table.getFilteredRowModel().rows.length} itens
            </PaginacaoInfo>
            <Botao
              $variante="secundario"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              Próxima →
            </Botao>
          </GrupoBotoes>
        </Paginacao>
      </RodapeTabela>

      {editando !== null && (
        <ServicoForm
          inicial={editando}
          onSalvo={() => {
            setEditando(null);
            carregar();
          }}
          onCancelar={() => setEditando(null)}
        />
      )}
    </section>
  );
}
