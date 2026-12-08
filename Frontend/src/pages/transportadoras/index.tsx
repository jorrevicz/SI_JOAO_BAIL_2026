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
import {
  transportadorasService,
  type Transportadora,
  type TransportadoraListagem,
} from '../../services/transportadoras';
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
import TransportadoraForm from './TransportadoraForm';
import { InfoBlock } from '../../components/tabela/style';
import { classeAlinhamento, classeLinha } from '../../components/tabela/colunas';

const columnHelper = createColumnHelper<TransportadoraListagem>();

export default function TransportadorasPage() {
  'use no memo';
  const [dados, setDados] = useState<TransportadoraListagem[]>([]);
  const [editando, setEditando] = useState<Partial<Transportadora> | null>(null);
  const [erro, setErro] = useState('');
  const { sorting, setSorting } = useTabelaOrdenada('transportadora');
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });

  const carregar = () =>
    transportadorasService
      .listar()
      .then(setDados)
      .catch((err: Error) => setErro(err.message));

  useEffect(() => {
    carregar();
  }, []);

  const excluir = async (id: number) => {
    if (!confirm('Confirma a exclusão desta transportadora?')) {
      return;
    }
    setErro('');

    try {
      await transportadorasService.remover(id);

      carregar();
    } catch (err) {
      setErro((err as Error).message);
    }
  };

  const columns = [
    columnHelper.accessor('codTransp', { meta: { numerico: true }, header: 'Código' }),
    columnHelper.accessor('transportadora', {
      header: 'Transportadora',
      cell: (info) => <InfoBlock title={info.getValue() ?? undefined}>{info.getValue()}</InfoBlock>,
    }),
    columnHelper.accessor('nomeFantasia', {
      header: 'Nome fantasia',
      cell: (info) => (
        <InfoBlock title={info.getValue() || undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('tipoPessoa', {
      header: 'Tipo Pessoa',
      cell: (info) =>
        info.getValue() === 'FISICA' ? 'Física' : info.getValue() === 'JURIDICA' ? 'Jurídica' : '—',
    }),
    columnHelper.accessor('codCidade', { meta: { numerico: true }, header: 'Código Cidade' }),
    columnHelper.accessor('cidade', {
      header: 'Cidade',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('enderecoTransp', {
      header: 'Endereço',
      cell: (info) => (
        <InfoBlock title={info.getValue() || undefined}>{info.getValue() ?? '-'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('numeroTransp', {
      meta: { numerico: true },
      header: 'Número',
      cell: (info) => info.getValue() ?? '-',
    }),
    columnHelper.accessor('codVeiculo', {
      meta: { numerico: true },
      header: 'Código Veículo',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('placaVeiculo', {
      header: () => (
        <>
          Placa do
          <br />
          Veículo
        </>
      ),
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('cpfCnpjTransp', {
      meta: { numerico: true },
      header: 'CPF / CNPJ',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('inscEstTranspSubTrib', {
      meta: { numerico: true },
      header: 'Inscrição Estadual de Substituição Tributária',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('cepTransp', {
      meta: { numerico: true },
      header: 'CEP',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('bairroTransp', {
      header: 'Bairro',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('foneTransp', {
      meta: { numerico: true },
      header: 'Telefone',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('email', {
      header: 'E-mail',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('apelido', {
      header: 'Apelido',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('rg', {
      meta: { numerico: true },
      header: 'RG',
      cell: (info) => info.getValue() ?? '—',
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
                excluir(row.original.codTransp);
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
        <h2>Transportadoras</h2>

        <Botao onClick={() => setEditando({})}>Nova Transportadora</Botao>
      </Toolbar>

      <InputBusca
        placeholder="Buscar transportadoras…"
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
        <TransportadoraForm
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
