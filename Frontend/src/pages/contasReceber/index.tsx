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
  contasReceberService,
  type ContaAReceber,
  type ContaAReceberListagem,
} from '../../services/contasReceber';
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
import ContaReceberForm, { type ModoConta } from './ContaReceberForm';
import { InfoBlock } from '../../components/tabela/style';
import { classeAlinhamento, classeLinha } from '../../components/tabela/colunas';

const columnHelper = createColumnHelper<ContaAReceberListagem>();

function ChaveConta(conta: ContaAReceber) {
  return `${conta.numero}-${conta.modelo}-${conta.serie}-${conta.codCliente}-${conta.parcela}`;
}

export default function ContasReceberPage() {
  'use no memo';
  const [dados, setDados] = useState<ContaAReceberListagem[]>([]);
  const [editando, setEditando] = useState<Partial<ContaAReceber> | null>(null);
  const [modoForm, setModoForm] = useState<ModoConta | undefined>(undefined);
  const [erro, setErro] = useState('');
  const { sorting, setSorting } = useTabelaOrdenada(['codCliente', 'numero', 'parcela']);
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });

  const carregar = () =>
    contasReceberService
      .listar()
      .then(setDados)
      .catch((err: Error) => setErro(err.message));

  useEffect(() => {
    carregar();
  }, []);

  const abrirForm = (conta: Partial<ContaAReceber>, modo?: ModoConta) => {
    setModoForm(modo);
    setEditando(conta);
  };

  const columns = [
    columnHelper.accessor('modelo', { meta: { numerico: true }, header: 'Modelo' }),
    columnHelper.accessor('serie', { meta: { numerico: true }, header: 'Série' }),
    columnHelper.accessor('numero', { meta: { numerico: true }, header: 'Número' }),
    columnHelper.accessor('parcela', { meta: { numerico: true }, header: 'Parcela' }),
    // OS de origem (faturamento da OS): a busca pelo número reúne as contas das peças e dos serviços.
    columnHelper.accessor((conta) => conta.numOdS ?? '—', {
      id: 'numOdS',
      meta: { numerico: true },
      header: 'OS',
    }),
    columnHelper.accessor('codCliente', {
      meta: { numerico: true },
      header: () => (
        <>
          Código
          <br />
          Cliente
        </>
      ),
    }),
    columnHelper.accessor('cliente', {
      header: 'Cliente',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('codFormaDePag', {
      meta: { numerico: true },
      header: () => (
        <>
          Código
          <br />
          Forma de Pagamento
        </>
      ),
    }),
    columnHelper.accessor('formaDePag', {
      header: () => (
        <>
          Forma de
          <br />
          Pagamento
        </>
      ),
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('dtBaixa', {
      header: 'Data da Baixa',
      cell: (info) => (
        <InfoBlock>{info.getValue() ? formatarData(info.getValue()!) : '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('dtVencimento', {
      header: 'Vencimento',
      cell: (info) => (
        <InfoBlock>{info.getValue() ? formatarData(info.getValue()!) : '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('valor', { meta: { numerico: true }, header: 'Valor' }),
    columnHelper.accessor('juro', { meta: { numerico: true }, header: 'Juro' }),
    columnHelper.accessor('desconto', { meta: { numerico: true }, header: 'Desconto' }),
    columnHelper.accessor('multa', { meta: { numerico: true }, header: 'Multa' }),
    columnHelper.accessor('valorBaixa', {
      meta: { numerico: true },
      header: 'Valor da Baixa',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('justificativaCancelamento', {
      header: 'Cancelamento',
      cell: (info) => (
        <InfoBlock title={info.getValue() || undefined}>{info.getValue() ?? '—'}</InfoBlock>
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
    columnHelper.accessor('isActive', {
      header: 'Status',
      cell: (info) => (info.getValue() ? 'Ativo' : 'Inativo'),
    }),
    columnHelper.display({
      id: 'acoes',
      header: 'Ações',
      // Consulta e baixa: a conta a receber não é cadastrada nem cancelada por esta tela.
      cell: ({ row }) => {
        const estaAberta = row.original.isActive && !row.original.dtBaixa;

        return (
          <GrupoBotoes>
            {estaAberta ? (
              <Botao
                onClick={(evento) => {
                  evento.stopPropagation();
                  abrirForm(row.original, 'baixar');
                }}
              >
                <InfoBlock>Registrar baixa</InfoBlock>
              </Botao>
            ) : (
              <Botao
                $variante="secundario"
                onClick={(evento) => {
                  evento.stopPropagation();
                  abrirForm(row.original, 'consulta');
                }}
              >
                Consultar
              </Botao>
            )}
          </GrupoBotoes>
        );
      },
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
        <h2>Contas a Receber</h2>
      </Toolbar>

      <InputBusca
        placeholder="Buscar contas a receber…"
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
              <tr className={classeLinha(row.original)} key={ChaveConta(row.original)}>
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

      {editando !== null && (
        <ContaReceberForm
          modo={modoForm}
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
