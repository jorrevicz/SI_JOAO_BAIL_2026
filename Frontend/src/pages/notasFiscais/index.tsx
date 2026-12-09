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
import { notasFiscaisService, type NotaFiscalDetalhe } from '../../services/notasFiscais';
import { vendasService, type VendaDetalhe } from '../../services/vendas';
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
import NotasEntrada from './NotasEntrada';
import VendaConsulta from '../vendas/VendaConsulta';
import { classeAlinhamento, classeLinha } from '../../components/tabela/colunas';

type TipoNota = 'Entrada (NF-e)' | 'Saída (NF-e)' | 'Serviço (NFS-e)';

// Linha comum às três listagens: entrada (compra), saída (venda) e serviço (faturamento da
// OS). O parceiro é o fornecedor na entrada e o cliente nas demais.
interface LinhaNota {
  tipo: TipoNota;
  modelo: string;
  serie: string;
  numero: string;
  codParceiro: number;
  parceiro: string;
  emissao: string;
  numOdS: number | null;
  vlrTotalNota: string;
  justificativaCancelamento: string | null;
  isActive: boolean;
}

const columnHelper = createColumnHelper<LinhaNota>();

// Notas fiscais de todos os tipos já gerados: só consulta. A NF-e de entrada nasce com a
// compra; a de saída e a NFS-e, com a venda (avulsa ou do faturamento da OS) — consultar
// essas é consultar a venda.
export default function NotasFiscaisPage() {
  'use no memo';
  const [dados, setDados] = useState<LinhaNota[]>([]);
  const [notaEntrada, setNotaEntrada] = useState<NotaFiscalDetalhe | null>(null);
  const [venda, setVenda] = useState<VendaDetalhe | null>(null);
  const [erro, setErro] = useState('');
  const { sorting, setSorting } = useTabelaOrdenada(['tipo', 'parceiro', 'numero']);
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });

  useEffect(() => {
    Promise.all([
      notasFiscaisService.listar(),
      notasFiscaisService.listarSaidas(),
      notasFiscaisService.listarServicos(),
    ])
      .then(([entradas, saidas, servicos]) =>
        setDados([
          ...entradas.map((nota): LinhaNota => ({
            tipo: 'Entrada (NF-e)',
            modelo: nota.modelo,
            serie: nota.serie,
            numero: nota.numero,
            codParceiro: nota.codFornecedor,
            parceiro: nota.fornecedor,
            emissao: nota.dhEmiNfe,
            numOdS: null,
            vlrTotalNota: nota.vlrTotalNota,
            justificativaCancelamento: nota.justificativaCancelamento,
            isActive: nota.isActive,
          })),
          ...saidas.map((nota): LinhaNota => ({
            tipo: 'Saída (NF-e)',
            modelo: nota.modelo,
            serie: nota.serie,
            numero: nota.numero,
            codParceiro: nota.codCliente,
            parceiro: nota.cliente,
            emissao: nota.dhEmiNfe,
            numOdS: null,
            vlrTotalNota: nota.vlrTotalNota,
            justificativaCancelamento: nota.justificativaCancelamento,
            isActive: nota.isActive,
          })),
          ...servicos.map((nota): LinhaNota => ({
            tipo: 'Serviço (NFS-e)',
            modelo: nota.modelo,
            serie: nota.serie,
            numero: nota.numero,
            codParceiro: nota.codCliente,
            parceiro: nota.cliente,
            emissao: nota.dtEmissao,
            numOdS: nota.numOdS,
            vlrTotalNota: nota.vlrTotalNota,
            justificativaCancelamento: nota.justificativaCancelamento,
            isActive: nota.isActive,
          })),
        ])
      )
      .catch((err: Error) => setErro(err.message));
  }, []);

  const consultar = async (nota: LinhaNota) => {
    setErro('');

    try {
      if (nota.tipo === 'Entrada (NF-e)') {
        setNotaEntrada(
          await notasFiscaisService.obter({
            numero: nota.numero,
            modelo: nota.modelo,
            serie: nota.serie,
            codFornecedor: nota.codParceiro,
          })
        );
      } else {
        setVenda(
          await vendasService.obter({
            numero: nota.numero,
            modelo: nota.modelo,
            serie: nota.serie,
            codCliente: nota.codParceiro,
          })
        );
      }
    } catch (err) {
      setErro((err as Error).message);
    }
  };

  const columns = [
    columnHelper.accessor('tipo', {
      header: 'Tipo',
      cell: (info) => <InfoBlock title={info.getValue()}>{info.getValue()}</InfoBlock>,
    }),
    columnHelper.accessor('modelo', { meta: { numerico: true }, header: 'Modelo' }),
    columnHelper.accessor('serie', { meta: { numerico: true }, header: 'Série' }),
    columnHelper.accessor('numero', { meta: { numerico: true }, header: 'Número' }),
    columnHelper.accessor('codParceiro', { meta: { numerico: true }, header: 'Cód. Parceiro' }),
    columnHelper.accessor('parceiro', {
      header: 'Fornecedor / Cliente',
      cell: (info) => <InfoBlock title={info.getValue()}>{info.getValue()}</InfoBlock>,
    }),
    columnHelper.accessor('emissao', {
      header: 'Emissão',
      cell: (info) => <InfoBlock>{formatarData(info.getValue())}</InfoBlock>,
    }),
    columnHelper.accessor((nota) => nota.numOdS ?? '—', {
      id: 'numOdS',
      meta: { numerico: true },
      header: 'OS',
    }),
    columnHelper.accessor('vlrTotalNota', { meta: { numerico: true }, header: 'Total (R$)' }),
    columnHelper.accessor((nota) => (nota.isActive ? 'Gerada' : 'Cancelada'), {
      id: 'situacao',
      header: 'Situação',
    }),
    columnHelper.accessor('justificativaCancelamento', {
      header: 'Justificativa do cancelamento',
      cell: (info) => <InfoBlock title={info.getValue() ?? ''}>{info.getValue() ?? '—'}</InfoBlock>,
    }),
    columnHelper.display({
      id: 'acoes',
      header: 'Ações',
      cell: ({ row }) => (
        <GrupoBotoes>
          <Botao $variante="secundario" onClick={() => void consultar(row.original)}>
            Consultar
          </Botao>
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
        <h2>Notas Fiscais</h2>
      </Toolbar>

      <InputBusca
        placeholder="Buscar notas fiscais (tipo, número, parceiro, OS…)"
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
                key={`${row.original.tipo}-${row.original.modelo}-${row.original.serie}-${row.original.numero}-${row.original.codParceiro}`}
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

      {notaEntrada !== null && (
        <NotasEntrada
          modo="consulta"
          nota={notaEntrada}
          onConcluido={() => setNotaEntrada(null)}
          onFechar={() => setNotaEntrada(null)}
        />
      )}

      {venda !== null && (
        <VendaConsulta
          modo="consulta"
          venda={venda}
          onConcluido={() => setVenda(null)}
          onFechar={() => setVenda(null)}
        />
      )}
    </section>
  );
}
