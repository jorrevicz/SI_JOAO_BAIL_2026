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
import { funcionariosService, type FuncionarioListagem } from '../../services/funcionarios';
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
import FuncionarioForm from './FuncionarioForm';
import { classeAlinhamento, classeLinha } from '../../components/tabela/colunas';

const columnHelper = createColumnHelper<FuncionarioListagem>();

export default function FuncionariosPage() {
  'use no memo';
  const [dados, setDados] = useState<FuncionarioListagem[]>([]);
  const [editando, setEditando] = useState<Partial<FuncionarioListagem> | null>(null);
  const [erro, setErro] = useState('');
  const { sorting, setSorting } = useTabelaOrdenada('funcionario');
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });

  const carregar = () =>
    funcionariosService
      .listar({ limit: 100 })
      .then(setDados)
      .catch((err: Error) => setErro(err.message));

  useEffect(() => {
    carregar();
  }, []);

  const excluir = async (id: number) => {
    if (!confirm('Confirma a exclusão deste funcionário?')) {
      return;
    }
    setErro('');

    try {
      await funcionariosService.remover(id);
      carregar();
    } catch (err) {
      setErro((err as Error).message);
    }
  };

  const columns = [
    columnHelper.accessor('codFuncionario', { meta: { numerico: true }, header: 'Código' }),
    columnHelper.accessor('funcionario', {
      header: 'Funcionário',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('funcFone', { meta: { numerico: true }, header: 'Telefone' }),
    columnHelper.accessor('codCargo', {
      meta: { numerico: true },
      header: () => (
        <>
          Código
          <br />
          Cargo
        </>
      ),
    }),
    columnHelper.accessor('cargo', {
      header: 'Cargo',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('codCidade', {
      meta: { numerico: true },
      header: () => (
        <>
          Código
          <br />
          Cidade
        </>
      ),
    }),
    columnHelper.accessor('cidade', {
      header: 'Cidade',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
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
                excluir(row.original.codFuncionario);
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
        <h2>Funcionários</h2>
        <Botao onClick={() => setEditando({})}>Novo Funcionário</Botao>
      </Toolbar>

      <InputBusca
        placeholder="Buscar funcionários…"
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
        <FuncionarioForm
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
