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
  ordensServicoService,
  type OrdemServico,
  type OrdemServicoListagem,
} from '../../services/ordensServico';
import { type Cliente } from '../../services/clientes';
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
import { InfoBlock } from '../../components/tabela/style';
import OrdemServicoForm from './OrdemServicoForm';
import DiagnosticoModal from './DiagnosticoModal';
import ExecucaoModal from './ExecucaoModal';
import VendaConsulta from '../vendas/VendaConsulta';
import { vendasService, type VendaDetalhe, type VendaId } from '../../services/vendas';
import OrdemServicoConsulta from './OrdemServicoConsulta';
import FaturamentoModal from './FaturamentoModal';
import EntregaModal from './EntregaModal';
import CancelarOSModal from './CancelarOSModal';
import { ClienteConsulta } from '../clientes/ClienteConsulta';
import { classeAlinhamento, classeLinha } from '../../components/tabela/colunas';

const columnHelper = createColumnHelper<OrdemServicoListagem>();

// Rótulo da ação de diagnóstico na listagem, ou null quando ela não deve aparecer:
// - sem diagnóstico ainda: "Diagnóstico" ( registro completo );
// - diagnosticada, sem execução e com peça aguardando aprovação: "Editar Diagnóstico" ( só a
//   aprovação das peças pendentes );
// - nos demais casos ( OS inativa, execução registrada ou nada pendente ): só pela consulta.
const AcaoDiagnostico = (ordemServico: OrdemServicoListagem) => {
  if (!ordemServico.isActive) {
    return null;
  }

  if (ordemServico.dtAtendimento === null) {
    return 'Diagnóstico';
  }

  if (ordemServico.dtExecucao === null && ordemServico.situacao === 'Aguardando aprovação') {
    return 'Editar Diagnóstico';
  }

  return null;
};

export default function OrdensServicoPage() {
  'use no memo';
  const [dados, setDados] = useState<OrdemServicoListagem[]>([]);
  const [abrindo, setAbrindo] = useState(false);
  const [consultando, setConsultando] = useState<number | null>(null);
  const [consultandoVenda, setConsultandoVenda] = useState<VendaDetalhe | null>(null);
  const [diagnosticando, setDiagnosticando] = useState<OrdemServico | null>(null);
  const [executando, setExecutando] = useState<OrdemServico | null>(null);
  const [faturando, setFaturando] = useState<number | null>(null);
  const [entregando, setEntregando] = useState<OrdemServico | null>(null);
  const [cancelando, setCancelando] = useState<OrdemServico | null>(null);
  const [clienteFiltro, setClienteFiltro] = useState<Cliente | null>(null);
  const [consultandoCliente, setConsultandoCliente] = useState(false);
  const [erro, setErro] = useState('');
  const { sorting, setSorting } = useTabelaOrdenada('numOdS');
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });

  const carregar = () =>
    ordensServicoService
      .listar({ codCliente: clienteFiltro?.codCliente })
      .then(setDados)
      .catch((err: Error) => setErro(err.message));

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    carregar();
  }, [clienteFiltro]);

  const excluir = async (numOdS: number) => {
    if (!confirm('Confirma a exclusão desta ordem de serviço?')) {
      return;
    }
    setErro('');

    try {
      await ordensServicoService.remover(numOdS);
      carregar();
    } catch (err) {
      setErro((err as Error).message);
    }
  };

  const consultarVenda = async (chave: VendaId) => {
    setErro('');

    try {
      setConsultandoVenda(await vendasService.obter(chave));
    } catch (err) {
      setErro((err as Error).message);
    }
  };

  const HandleSelecionarClienteFiltro = (oCliente: Cliente) => {
    setClienteFiltro(oCliente);
    setConsultandoCliente(false);
  };

  const columns = [
    columnHelper.accessor('numOdS', { meta: { numerico: true }, header: 'Número' }),
    columnHelper.accessor('codCliente', { meta: { numerico: true }, header: 'Código Cliente' }),
    columnHelper.accessor('cliente', {
      header: 'Cliente',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('atendente', {
      header: 'Atendente',
      cell: (info) => <InfoBlock title={info.getValue() ?? undefined}>{info.getValue()}</InfoBlock>,
    }),
    columnHelper.accessor('dtAtendimento', {
      header: () => (
        <>
          Data de
          <br />
          Atendimento
        </>
      ),
      cell: (info) => (
        <InfoBlock>{info.getValue() ? formatarData(info.getValue()!) : '-'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('dtExecucao', {
      header: () => (
        <>
          Data de
          <br />
          Execução
        </>
      ),
      cell: (info) => (
        <InfoBlock>{info.getValue() ? formatarData(info.getValue()!) : '-'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('codAparelho', {
      meta: { numerico: true },
      header: () => (
        <>
          Código do
          <br />
          Aparelho
        </>
      ),
    }),
    columnHelper.accessor('nomeAparelho', {
      header: 'Aparelho',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('acessorio', {
      header: 'Acessório',
      cell: (info) => (
        <InfoBlock title={info.getValue() || undefined}>{info.getValue() ?? '-'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('defeito', {
      header: 'Defeito relatado',
      cell: (info) => <InfoBlock title={info.getValue() ?? undefined}>{info.getValue()}</InfoBlock>,
    }),
    columnHelper.accessor('obsBalcao', {
      header: () => (
        <>
          Observação
          <br />
          Balcão
        </>
      ),
      cell: (info) => (
        <InfoBlock title={info.getValue() || undefined}>{info.getValue() ?? '-'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('obsTecnica', {
      header: () => (
        <>
          Observação
          <br />
          Técnica
        </>
      ),
      cell: (info) => (
        <InfoBlock title={info.getValue() || undefined}>{info.getValue() ?? '-'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('entreguePara', {
      header: () => (
        <>
          Entregue
          <br />
          Para
        </>
      ),
      cell: (info) => (
        <InfoBlock title={info.getValue() || undefined}>{info.getValue() ?? '-'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('tipoOdS', {
      header: 'Tipo',
      cell: (info) => (
        <InfoBlock title={info.getValue() ?? undefined}>{info.getValue() ?? '—'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('situacao', {
      header: 'Situação',
      cell: (info) => (
        <InfoBlock title={info.getValue() || undefined}>{info.getValue() ?? '-'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('codEquipamento', {
      meta: { numerico: true },
      header: () => (
        <>
          Código do
          <br />
          Equipamento
        </>
      ),
      cell: (info) => info.getValue() ?? '-',
    }),
    columnHelper.accessor('historicoManutencao', {
      header: () => (
        <>
          Histórico de
          <br />
          Manutenção
        </>
      ),
      cell: (info) => (
        <InfoBlock title={info.getValue() || undefined}>{info.getValue() ?? '-'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('solicitante', {
      header: 'Solicitante',
      cell: (info) => (
        <InfoBlock title={info.getValue() || undefined}>{info.getValue() ?? '-'}</InfoBlock>
      ),
    }),
    columnHelper.accessor('dtAtendimento', {
      id: 'diagnostico',
      header: 'Diagnóstico',
      cell: (info) => (
        <InfoBlock>{info.getValue() ? formatarData(info.getValue()!) : 'Pendente'}</InfoBlock>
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
    columnHelper.accessor('isActive', { header: 'Status' }),
    columnHelper.accessor('codUser', {
      meta: { numerico: true },
      header: 'Código Usuário',
      cell: (info) => info.getValue() ?? '-',
    }),
    columnHelper.display({
      id: 'acoes',
      header: 'Ações',
      cell: ({ row }) => (
        // Rótulos sem quebra de linha: a linha da tabela não cresce com os botões.
        <GrupoBotoes style={{ whiteSpace: 'nowrap' }}>
          <Botao
            $variante="secundario"
            onClick={(evento) => {
              evento.stopPropagation();
              setConsultando(row.original.numOdS);
            }}
          >
            Consultar OS
          </Botao>
          {/* Notas do faturamento: NF-e das peças e NFS-e dos serviços (venda ativa). */}
          {row.original.vendaPecas && (
            <Botao
              $variante="secundario"
              onClick={(evento) => {
                evento.stopPropagation();
                void consultarVenda(row.original.vendaPecas!);
              }}
            >
              Consultar NF-e
            </Botao>
          )}
          {row.original.vendaServicos && (
            <Botao
              $variante="secundario"
              onClick={(evento) => {
                evento.stopPropagation();
                void consultarVenda(row.original.vendaServicos!);
              }}
            >
              Consultar NFS-e
            </Botao>
          )}
          {AcaoDiagnostico(row.original) !== null && (
            <Botao
              $variante="secundario"
              onClick={(evento) => {
                evento.stopPropagation();
                setDiagnosticando(row.original);
              }}
            >
              {AcaoDiagnostico(row.original)}
            </Botao>
          )}
          {/* Execução só depois do diagnóstico, com o orçamento decidido (sem peça aguardando
              aprovação) e enquanto não registrada; depois, só pela consulta. */}
          {row.original.isActive &&
            row.original.dtAtendimento !== null &&
            row.original.dtExecucao === null &&
            row.original.situacao !== 'Aguardando aprovação' && (
              <Botao
                $variante="secundario"
                onClick={(evento) => {
                  evento.stopPropagation();
                  setExecutando(row.original);
                }}
              >
                Execução
              </Botao>
            )}
          {/* Faturamento pelas Vendas: depois da execução, com o orçamento decidido. */}
          {row.original.isActive &&
            row.original.dtExecucao !== null &&
            row.original.situacao === 'Executada' && (
              <Botao
                onClick={(evento) => {
                  evento.stopPropagation();
                  setFaturando(row.original.numOdS);
                }}
              >
                Faturar
              </Botao>
            )}
          {/* Entrega só com todas as parcelas das vendas da OS recebidas (baixadas). */}
          {row.original.isActive &&
            row.original.situacao === 'Faturada' &&
            row.original.parcelasEmAberto === 0 && (
              <Botao
                onClick={(evento) => {
                  evento.stopPropagation();
                  setEntregando(row.original);
                }}
              >
                Entregar
              </Botao>
            )}
          {/* Antes da execução a OS é excluída; depois, cancelada (desfaz o faturamento). */}
          {row.original.isActive && row.original.dtExecucao === null && (
            <Botao
              $variante="perigo"
              onClick={(evento) => {
                evento.stopPropagation();
                excluir(row.original.numOdS);
              }}
            >
              Excluir
            </Botao>
          )}
          {row.original.isActive &&
            row.original.dtExecucao !== null &&
            row.original.situacao !== 'Entregue' && (
              <Botao
                $variante="perigo"
                onClick={(evento) => {
                  evento.stopPropagation();
                  setCancelando(row.original);
                }}
              >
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
        <h2>Ordens de Serviço</h2>
        <Botao onClick={() => setAbrindo(true)}>Nova OS</Botao>
      </Toolbar>

      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '1rem' }}>
        <InputBusca
          placeholder="Buscar ordens de serviço…"
          value={globalFilter}
          onChange={(evento) => setGlobalFilter(evento.target.value)}
          style={{ marginBottom: 0 }}
        />
        <Botao $variante="secundario" onClick={() => setConsultandoCliente(true)}>
          Filtrar por cliente
        </Botao>
        {clienteFiltro && (
          <>
            <span style={{ fontSize: '0.875rem' }}>{clienteFiltro.cliente}</span>
            <Botao $variante="secundario" onClick={() => setClienteFiltro(null)}>
              Limpar filtro
            </Botao>
          </>
        )}
      </div>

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

      {abrindo && (
        <OrdemServicoForm
          onSalvo={() => {
            setAbrindo(false);
            carregar();
          }}
          onCancelar={() => setAbrindo(false)}
        />
      )}

      {consultando !== null && (
        <OrdemServicoConsulta numOdS={consultando} onFechar={() => setConsultando(null)} />
      )}

      {consultandoVenda !== null && (
        <VendaConsulta
          modo="consulta"
          venda={consultandoVenda}
          onConcluido={() => setConsultandoVenda(null)}
          onFechar={() => setConsultandoVenda(null)}
        />
      )}

      {diagnosticando !== null && (
        <DiagnosticoModal
          os={diagnosticando}
          onSalvo={() => {
            setDiagnosticando(null);
            carregar();
          }}
          onCancelar={() => setDiagnosticando(null)}
        />
      )}

      {executando !== null && (
        <ExecucaoModal
          os={executando}
          onSalvo={() => {
            setExecutando(null);
            carregar();
          }}
          onCancelar={() => setExecutando(null)}
        />
      )}

      {faturando !== null && (
        <FaturamentoModal
          numOdS={faturando}
          onFaturado={carregar}
          onFechar={() => setFaturando(null)}
        />
      )}

      {entregando !== null && (
        <EntregaModal
          os={entregando}
          onSalvo={() => {
            setEntregando(null);
            carregar();
          }}
          onCancelar={() => setEntregando(null)}
        />
      )}

      {cancelando !== null && (
        <CancelarOSModal
          os={cancelando}
          onSalvo={() => {
            setCancelando(null);
            carregar();
          }}
          onCancelar={() => setCancelando(null)}
        />
      )}

      {consultandoCliente && (
        <ClienteConsulta
          onSelecionar={HandleSelecionarClienteFiltro}
          onCancelar={() => setConsultandoCliente(false)}
        />
      )}
    </section>
  );
}
