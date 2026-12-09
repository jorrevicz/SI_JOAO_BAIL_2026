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
import { classeAlinhamento, classeLinha } from '../../components/tabela/colunas';
import { vendasService, type Venda, type VendaDetalhe } from '../../services/vendas';
import VendaForm from './VendaForm';
import VendaConsulta, { type ModoConsultaVenda } from './VendaConsulta';
import {
  Toolbar,
  Botao,
  InputBusca,
  InfoBlock,
  TabelaWrapper,
  Tabela,
  RodapeTabela,
  Paginacao,
  PaginacaoInfo,
  Alerta,
  GrupoBotoes,
} from './style';

const columnHelper = createColumnHelper<Venda>();

export default function VendasPage() {
  'use no memo';
  const [dados, setDados] = useState<Venda[]>([]);
  const [novaVenda, setNovaVenda] = useState(false);
  const [consulta, setConsulta] = useState<{
    modo: ModoConsultaVenda;
    venda: VendaDetalhe;
  } | null>(null);
  const [erro, setErro] = useState('');
  const { sorting, setSorting } = useTabelaOrdenada(['cliente', 'numero']);
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });

  const carregar = () =>
    vendasService
      .listar()
      .then(setDados)
      .catch((err: Error) => setErro(err.message));

  useEffect(() => {
    carregar();
  }, []);

  const abrir = async (venda: Venda, modo: ModoConsultaVenda) => {
    setErro('');

    try {
      setConsulta({ modo, venda: await vendasService.obter(venda) });
    } catch (err) {
      setErro((err as Error).message);
    }
  };

  const columns = [
    columnHelper.accessor('modelo', { meta: { numerico: true }, header: 'Modelo' }),
    columnHelper.accessor('serie', { meta: { numerico: true }, header: 'Série' }),
    columnHelper.accessor('numero', { meta: { numerico: true }, header: 'Número' }),
    columnHelper.accessor('codCliente', { meta: { numerico: true }, header: 'Cód. Cliente' }),
    columnHelper.accessor('cliente', {
      header: 'Cliente',
      cell: (info) => <InfoBlock title={info.getValue() ?? undefined}>{info.getValue()}</InfoBlock>,
    }),
    columnHelper.accessor(
      (venda) => (venda.tipo === 'servicos' ? 'Serviços (NFS-e)' : 'Produtos (NF-e)'),
      {
        id: 'tipo',
        header: 'Tipo',
        cell: (info) => <InfoBlock title={info.getValue()}>{info.getValue()}</InfoBlock>,
      }
    ),
    columnHelper.accessor((venda) => venda.numOdS ?? '—', {
      id: 'numOdS',
      meta: { numerico: true },
      header: 'OS',
    }),
    columnHelper.accessor('dtEmissao', {
      header: 'Emissão',
      cell: (info) => {
        const dia = info.getValue();

        return <InfoBlock>{dia ? formatarData(dia) : '—'}</InfoBlock>;
      },
    }),
    columnHelper.accessor('dtSaida', {
      header: 'Saída',
      cell: (info) => {
        const dia = info.getValue();

        return <InfoBlock>{dia ? formatarData(dia) : '—'}</InfoBlock>;
      },
    }),
    columnHelper.accessor(
      (registro) => (registro.justificativaCancelamento ? 'Cancelada' : 'Lançada'),
      {
        header: 'Situação',
        id: 'situacao',
      }
    ),
    columnHelper.accessor('justificativaCancelamento', {
      header: 'Justificativa do cancelamento',
      cell: (info) => <InfoBlock title={info.getValue() ?? ''}>{info.getValue() ?? '—'}</InfoBlock>,
    }),
    columnHelper.accessor('vlrTotal', { meta: { numerico: true }, header: 'Total (R$)' }),
    columnHelper.display({
      id: 'acoes',
      header: 'Ações',
      cell: ({ row }) => (
        <GrupoBotoes>
          <Botao $variante="secundario" onClick={() => void abrir(row.original, 'consulta')}>
            Consultar
          </Botao>
          {row.original.isActive && (
            <Botao $variante="perigo" onClick={() => void abrir(row.original, 'cancelar')}>
              Cancelar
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
        <h2>Vendas</h2>
        <GrupoBotoes>
          <Botao onClick={() => setNovaVenda(true)}>Nova Venda</Botao>
        </GrupoBotoes>
      </Toolbar>

      <InputBusca
        placeholder="Buscar vendas…"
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
              <tr
                className={classeLinha(row.original)}
                key={`${row.original.numero}-${row.original.modelo}-${row.original.serie}-${row.original.codCliente}`}
              >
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
        </Paginacao>
      </RodapeTabela>

      {novaVenda && (
        <VendaForm
          onConcluido={() => {
            setNovaVenda(false);
            carregar();
          }}
          onFechar={() => setNovaVenda(false)}
        />
      )}

      {consulta && (
        <VendaConsulta
          modo={consulta.modo}
          venda={consulta.venda}
          onConcluido={() => {
            setConsulta(null);
            carregar();
          }}
          onFechar={() => setConsulta(null)}
        />
      )}
    </section>
  );
}
