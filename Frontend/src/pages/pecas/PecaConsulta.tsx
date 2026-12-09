import { useEffect, useState } from 'react';
import {
  useReactTable,
  createColumnHelper,
  type PaginationState,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  flexRender,
} from '@tanstack/react-table';
import { pecasService, type Peca } from '../../services/pecas';
import {
  AcoesBotoes,
  Botao,
  GrupoBotoes,
  InputBusca,
  ModalCard,
  ModalOverlay,
  Alerta,
  RodapeTabela,
  Tabela,
  TabelaWrapper,
  TrSelecionavel,
  Toolbar,
  Paginacao,
  PaginacaoInfo,
} from './style';
import { useTabelaOrdenada, getSortedRowModelInativosAoFinal } from '../../hooks/tabela';
import { InfoBlock } from '../../components/tabela/style';
import { classeAlinhamento, classeLinha } from '../../components/tabela/colunas';
import PecaForm from './PecaForm';

interface Props {
  onSelecionar: (aPeca: Peca) => void;
  onCancelar: () => void;
  // Restringe a lista a estas peças ( ex.: as aprovadas no orçamento da OS, na substituição ).
  // Com o filtro não há cadastro nem edição embutidos: uma peça nova não estaria aprovada.
  codigosPermitidos?: Set<number>;
}

const columnHelper = createColumnHelper<Peca>();

export function PecaConsulta({ onSelecionar, onCancelar, codigosPermitidos }: Props) {
  'use no memo';
  const [dados, setDados] = useState<Peca[]>([]);
  const [pecaSelecionada, setPecaSelecionada] = useState<Peca | null>(null);
  const [editando, setEditando] = useState<Partial<Peca> | null>(null);
  const [erro, setErro] = useState('');
  const { sorting, setSorting } = useTabelaOrdenada('peca');
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });

  const carregar = () =>
    pecasService
      .listar({ limit: 100 })
      .then(setDados)
      .catch((err: Error) => setErro(err.message));

  useEffect(() => {
    carregar();
  }, []);

  const columns = [
    columnHelper.accessor('codPeca', { meta: { numerico: true }, header: 'Código' }),
    columnHelper.accessor('peca', {
      header: 'Peça',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('codProduto', { meta: { numerico: true }, header: 'Cód. Produto' }),
    columnHelper.accessor('produto', {
      header: 'Produto vinculado',
      cell: (info) => <InfoBlock title={info.getValue()}>{info.getValue()}</InfoBlock>,
    }),
    columnHelper.accessor('isActive', { header: 'Status' }),
    ...(codigosPermitidos
      ? []
      : [
          columnHelper.display({
            id: 'acoes',
            header: 'Ações',
            cell: ({ row }) => (
              <Botao
                $variante="secundario"
                onClick={(evento) => {
                  evento.stopPropagation();
                  setEditando(row.original);
                }}
              >
                Editar
              </Botao>
            ),
          }),
        ]),
  ];

  const pecasVisiveis = codigosPermitidos
    ? dados.filter((peca) => codigosPermitidos.has(peca.codPeca))
    : dados;

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: pecasVisiveis,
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
    <>
      <ModalOverlay onClick={onCancelar}>
        <ModalCard
          onClick={(evento) => evento.stopPropagation()}
          style={{ maxWidth: '700px', width: '95vw' }}
        >
          <Toolbar>
            <h3>{codigosPermitidos ? 'Selecionar Peça Aprovada' : 'Selecionar Peça'}</h3>
            {!codigosPermitidos && <Botao onClick={() => setEditando({})}>Nova Peça</Botao>}
          </Toolbar>

          <InputBusca
            placeholder="Buscar peça.."
            value={globalFilter}
            onChange={(evento) => setGlobalFilter(evento.target.value)}
            autoFocus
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
                  <TrSelecionavel
                    className={classeLinha(row.original)}
                    key={row.id}
                    onClick={() => setPecaSelecionada(row.original)}
                    $selecionado={pecaSelecionada?.codPeca === row.original.codPeca}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className={classeAlinhamento(cell.column)}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </TrSelecionavel>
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

            <AcoesBotoes style={{ marginTop: '1rem' }}>
              <Botao type="button" $variante="secundario" onClick={onCancelar}>
                Cancelar
              </Botao>
              <Botao
                type="button"
                disabled={!pecaSelecionada}
                onClick={() => pecaSelecionada && onSelecionar(pecaSelecionada)}
              >
                Selecionar
              </Botao>
            </AcoesBotoes>
          </RodapeTabela>
        </ModalCard>
      </ModalOverlay>

      {editando !== null && (
        <PecaForm
          inicial={editando}
          onSalvo={(salvo) => {
            // Cadastro novo feito dentro da consulta já volta selecionado ao formulário de origem.
            const novo = Object.keys(editando).length === 0;

            setEditando(null);

            if (novo) {
              onSelecionar(salvo);
              return;
            }

            carregar();
          }}
          onCancelar={() => setEditando(null)}
        />
      )}
    </>
  );
}
