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
import { formatarData, formatarDataHora } from '../../utils/formatters';
import { comprasService, type Compra } from '../../services/compras';
import {
  Toolbar,
  GrupoBotoes,
  Botao,
  InputBusca,
  InfoBlock,
  TabelaWrapper,
  Tabela,
  RodapeTabela,
  Paginacao,
  PaginacaoInfo,
  Alerta,
} from './style';
import CompraForm from './CompraForm';
import { notasFiscaisService } from '../../services/notasFiscais';
import NotasEntrada, { type ModoNotaFiscal } from '../notasFiscais/NotasEntrada';
import type { NotaFiscalDetalhe } from '../../services/notasFiscais';
import { classeAlinhamento, classeLinha } from '../../components/tabela/colunas';

const columnHelper = createColumnHelper<Compra>();

// RN013 — toda compra nasce lançada; cancelada é derivada da justificativa.
function DescricaoSituacao(compra: Compra) {
  return compra.justificativaCancelamento ? 'Cancelada' : 'Lançada';
}

// A compra lançada é consultada (e cancelada) pela NF-e gerada com ela — a compra não tem
// consulta própria. O formulário da compra só existe para o lançamento (nova compra).
interface FormularioNotaAberto {
  modo: ModoNotaFiscal;
  nota: NotaFiscalDetalhe;
}

export default function ComprasPage() {
  'use no memo';
  const [dados, setDados] = useState<Compra[]>([]);
  const [novaCompra, setNovaCompra] = useState(false);
  const [formularioNota, setFormularioNota] = useState<FormularioNotaAberto | null>(null);
  const [erro, setErro] = useState('');
  const { sorting, setSorting } = useTabelaOrdenada(['fornecedor', 'numero']);
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });

  const carregar = () =>
    comprasService
      .listar()
      .then(setDados)
      .catch((err: Error) => setErro(err.message));

  useEffect(() => {
    carregar();
  }, []);

  // Consultar e cancelar abrem a NF-e da compra (mesmas chaves): ela traz itens, totais e
  // parcelas. Cancelar é da compra — a nota e as contas a pagar caem junto.
  const abrirNota = async (compra: Compra, modo: ModoNotaFiscal) => {
    setErro('');

    try {
      setFormularioNota({
        modo,
        nota: await notasFiscaisService.obter({
          numero: compra.numero,
          modelo: compra.modelo,
          serie: compra.serie,
          codFornecedor: compra.codForn,
        }),
      });
    } catch (err) {
      setErro((err as Error).message);
    }
  };

  const columns = [
    columnHelper.accessor('modelo', { meta: { numerico: true }, header: 'Modelo' }),
    columnHelper.accessor('serie', { meta: { numerico: true }, header: 'Série' }),
    columnHelper.accessor('numero', { meta: { numerico: true }, header: 'Número' }),
    columnHelper.accessor('codForn', { meta: { numerico: true }, header: 'Cód. Fornecedor' }),
    columnHelper.accessor('fornecedor', {
      header: 'Fornecedor',
      cell: (info) => <InfoBlock title={info.getValue() ?? undefined}>{info.getValue()}</InfoBlock>,
    }),
    columnHelper.accessor('dtEmissao', {
      header: 'Emissão',
      cell: (info) => <InfoBlock>{formatarData(info.getValue())}</InfoBlock>,
    }),
    columnHelper.accessor('dtChegada', {
      header: 'Chegada',
      cell: (info) => <InfoBlock>{formatarData(info.getValue())}</InfoBlock>,
    }),
    columnHelper.accessor('dtEntrada', {
      header: 'Entrada',
      cell: (info) => <InfoBlock>{formatarData(info.getValue())}</InfoBlock>,
    }),
    columnHelper.accessor('codTransp', {
      meta: { numerico: true },
      header: 'Cód. Transportadora',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('transportadora', {
      header: 'Transportadora',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('codCondDePag', {
      meta: { numerico: true },
      header: 'Cód. Cond. Pagamento',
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
    columnHelper.accessor('frete', { meta: { numerico: true }, header: 'Frete (R$)' }),
    columnHelper.accessor('seguro', { meta: { numerico: true }, header: 'Seguro (R$)' }),
    columnHelper.accessor('despesas', { meta: { numerico: true }, header: 'Despesas (R$)' }),
    columnHelper.accessor('vlrTotal', { meta: { numerico: true }, header: 'Total (R$)' }),
    columnHelper.accessor('situacaoNotaFiscal', {
      header: 'NF-e',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor((compra) => DescricaoSituacao(compra), {
      header: 'Situação',
      id: 'situacao',
      cell: (info) => <InfoBlock title={info.getValue() ?? undefined}>{info.getValue()}</InfoBlock>,
    }),
    columnHelper.accessor('justificativaCancelamento', {
      header: 'Justificativa do cancelamento',
      cell: (info) => <InfoBlock title={info.getValue() ?? ''}>{info.getValue() ?? '—'}</InfoBlock>,
    }),
    columnHelper.accessor('dtCriacao', {
      header: 'Criação',
      cell: (info) => <InfoBlock>{formatarDataHora(info.getValue())}</InfoBlock>,
    }),
    columnHelper.accessor('dtEdicao', {
      header: 'Edição',
      cell: (info) => <InfoBlock>{formatarDataHora(info.getValue())}</InfoBlock>,
    }),
    columnHelper.accessor('codUser', {
      meta: { numerico: true },
      header: 'Cód. Usuário',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('isActive', {
      header: 'Ativo',
      cell: (info) => (info.getValue() ? 'Sim' : 'Não'),
    }),
    columnHelper.display({
      id: 'acoes',
      header: 'Ações',
      cell: ({ row }) => {
        const compra = row.original;
        const cancelada = !compra.isActive;
        return (
          <GrupoBotoes>
            {/* A NF-e nasce com o lançamento: consultar a compra é consultar a nota. */}
            <Botao
              $variante="secundario"
              onClick={() => {
                void abrirNota(compra, 'consulta');
              }}
            >
              Consultar
            </Botao>
            {/* Soft delete da compra; nota e contas a pagar caem junto (409 se houver parcela paga). */}
            {!cancelada && (
              <Botao
                $variante="perigo"
                onClick={() => {
                  void abrirNota(compra, 'cancelar');
                }}
              >
                Cancelar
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
        <h2>Compras</h2>
        <GrupoBotoes>
          <Botao onClick={() => setNovaCompra(true)}>Nova Compra</Botao>
        </GrupoBotoes>
      </Toolbar>

      <>
        <InputBusca
          placeholder="Buscar compras…"
          value={globalFilter}
          onChange={(evento) => setGlobalFilter(evento.target.value)}
        />
      </>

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
                key={`${row.original.numero}-${row.original.modelo}-${row.original.serie}-${row.original.codForn}`}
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

      {novaCompra && (
        <CompraForm
          compra={null}
          modo="novo"
          onConcluido={() => {
            setNovaCompra(false);
            carregar();
          }}
          onFechar={() => setNovaCompra(false)}
        />
      )}

      {formularioNota !== null && (
        <NotasEntrada
          modo={formularioNota.modo}
          nota={formularioNota.nota}
          onConcluido={() => {
            setFormularioNota(null);
            carregar();
          }}
          onFechar={() => setFormularioNota(null)}
        />
      )}
    </section>
  );
}
