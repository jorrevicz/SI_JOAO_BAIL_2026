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
import { clientesService, type Cliente, type ClienteListagem } from '../../services/clientes';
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
import ClienteForm from './ClienteForm';
import { InfoBlock } from '../../components/tabela/style';
import { classeAlinhamento, classeLinha } from '../../components/tabela/colunas';

const columnHelper = createColumnHelper<ClienteListagem>();

export default function ClientesPage() {
  'use no memo';
  const [dados, setDados] = useState<ClienteListagem[]>([]);
  const [editando, setEditando] = useState<Partial<Cliente> | null>(null);
  const [erro, setErro] = useState('');
  const { sorting, setSorting } = useTabelaOrdenada('cliente');
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });

  const carregar = () =>
    clientesService
      .listar()
      .then(setDados)
      .catch((err: Error) => setErro(err.message));

  useEffect(() => {
    carregar();
  }, []);

  const excluir = async (id: number) => {
    if (!confirm('Confirma a exclusão deste cliente?')) {
      return;
    }
    setErro('');

    try {
      await clientesService.remover(id);
      carregar();
    } catch (err) {
      setErro((err as Error).message);
    }
  };

  const columns = [
    columnHelper.accessor('codCliente', { meta: { numerico: true }, header: 'Código' }),
    columnHelper.accessor('cliente', {
      header: 'Cliente',
      cell: (info) => <InfoBlock title={info.getValue() ?? undefined}>{info.getValue()}</InfoBlock>,
    }),
    columnHelper.accessor('codCidade', { meta: { numerico: true }, header: 'Código Cidade' }),
    columnHelper.accessor('cidade', {
      header: 'Cidade',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('codCondDePag', {
      meta: { numerico: true },
      header: () => (
        <>
          Código
          <br />
          Condição de Pagamento
        </>
      ),
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('condicaoPagamento', {
      header: () => (
        <>
          Condição de
          <br />
          Pagamento
        </>
      ),
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('tipoPessoa', {
      header: 'Tipo Pessoa',
      cell: (info) =>
        info.getValue() === 'FISICA' ? 'Física' : info.getValue() === 'JURIDICA' ? 'Jurídica' : '—',
    }),
    columnHelper.accessor('foneCl', {
      meta: { numerico: true },
      header: 'Telefone',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('cpfCnpjCl', {
      meta: { numerico: true },
      header: 'CPF / CNPJ',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('inscEstClSubTrib', {
      meta: { numerico: true },
      header: 'Inscrição Estadual de Substituição Tributária',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('apelido', {
      header: 'Apelido',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('nomeFantasia', {
      header: 'Nome fantasia',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('rg', {
      meta: { numerico: true },
      header: 'RG',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('dtNascimento', {
      header: 'Nascimento',
      cell: (info) => (info.getValue() ? formatarData(info.getValue()!) : '-'),
    }),
    columnHelper.accessor('dtFundacao', {
      header: 'Fundação',
      cell: (info) => (info.getValue() ? formatarData(info.getValue()!) : '-'),
    }),
    columnHelper.accessor('genero', {
      header: 'Gênero',
      cell: (info) =>
        (
          ({ MASCULINO: 'Masculino', FEMININO: 'Feminino', OUTRO: 'Outro' }) as Record<
            string,
            string
          >
        )[info.getValue() ?? ''] ?? '—',
    }),
    columnHelper.accessor('foneFixo', {
      meta: { numerico: true },
      header: 'Telefone fixo',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('email', {
      header: 'E-mail',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('enderecoCl', {
      header: 'Endereço',
      cell: (info) => <InfoBlock title={info.getValue() ?? undefined}>{info.getValue()}</InfoBlock>,
    }),
    columnHelper.accessor('numeroCl', {
      meta: { numerico: true },
      header: 'Número',
      cell: (info) => info.getValue() ?? '-',
    }),
    columnHelper.accessor('bairroCl', {
      header: 'Bairro',
      cell: (info) => <InfoBlock title={info.getValue() ?? undefined}>{info.getValue()}</InfoBlock>,
    }),
    columnHelper.accessor('cepCl', { meta: { numerico: true }, header: 'CEP' }),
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
        <>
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
                excluir(row.original.codCliente);
              }}
            >
              Excluir
            </Botao>
          )}
        </>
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
        <h2>Clientes</h2>
        <GrupoBotoes>
          <Botao onClick={() => setEditando({})}>Novo Cliente</Botao>
        </GrupoBotoes>
      </Toolbar>

      <InputBusca
        placeholder="Buscar clientes…"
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
        <ClienteForm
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
