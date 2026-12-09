import { useEffect, useState } from 'react';
import { formatarData } from '../../utils/formatters';
import { InfoBlock } from '../../components/tabela/style';
import { classeLinha } from '../../components/tabela/colunas';
import { procedimentosService, type Procedimento } from '../../services/procedimentos';
import {
  Toolbar,
  GrupoBotoes,
  Botao,
  TabelaWrapper,
  Tabela,
  TrSelecionavel,
  Alerta,
} from './style';
import ProcedimentoForm from './ProcedimentoForm';

// Ativos na ordem da checklist e, ao final, os excluídos (inativos), também pela ordem.
const ordenar = (lista: Procedimento[]) =>
  [...lista].sort(
    (primeiro, segundo) =>
      Number(segundo.isActive) - Number(primeiro.isActive) || primeiro.ordem - segundo.ordem
  );

/**
 * Procedimentos: a lista é a checklist padrão com que toda OS nasce (só os ativos), na ordem
 * mostrada. Selecione uma linha e mova-a para cima ou para baixo; "Salvar ordem" grava a
 * nova sequência, que vale para as OS abertas daqui em diante. Editar e Excluir ficam em
 * cada linha; o excluído sai das próximas OS e volta ao ser reativado pela edição.
 */
export default function ProcedimentosPage() {
  const [dados, setDados] = useState<Procedimento[]>([]);
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [ordemAlterada, setOrdemAlterada] = useState(false);
  const [salvandoOrdem, setSalvandoOrdem] = useState(false);
  const [editando, setEditando] = useState<Partial<Procedimento> | null>(null);
  const [erro, setErro] = useState('');

  const carregar = () =>
    procedimentosService
      .listar({ limit: 100 })
      .then((lista) => {
        setDados(ordenar(lista));
        setOrdemAlterada(false);
      })
      .catch((err: Error) => setErro(err.message));

  useEffect(() => {
    carregar();
  }, []);

  const excluir = async (id: number) => {
    if (!confirm('Confirma a exclusão deste procedimento? Ele continua nas OS já abertas.')) {
      return;
    }
    setErro('');

    try {
      await procedimentosService.remover(id);
      carregar();
    } catch (err) {
      setErro((err as Error).message);
    }
  };

  const indiceSelecionado = dados.findIndex((item) => item.codProcedimento === selecionado);
  const ativos = dados.filter((item) => item.isActive).length;

  // Só os ativos se movem (os excluídos ficam ao final, fora da checklist).
  const mover = (direcao: -1 | 1) => {
    const destino = indiceSelecionado + direcao;

    if (indiceSelecionado < 0 || destino < 0 || destino >= ativos) {
      return;
    }

    const copia = [...dados];
    [copia[indiceSelecionado], copia[destino]] = [copia[destino], copia[indiceSelecionado]];
    setDados(copia);
    setOrdemAlterada(true);
  };

  const salvarOrdem = async () => {
    setSalvandoOrdem(true);
    setErro('');

    try {
      await procedimentosService.reordenar(dados.map((item) => item.codProcedimento));
      await carregar();
    } catch (err) {
      setErro((err as Error).message);
    } finally {
      setSalvandoOrdem(false);
    }
  };

  const selecionadoAtivo = indiceSelecionado >= 0 && indiceSelecionado < ativos;

  return (
    <section>
      <Toolbar>
        <h2>Procedimentos</h2>
        <Botao onClick={() => setEditando({})}>Novo Procedimento</Botao>
      </Toolbar>

      <p style={{ marginBottom: '0.75rem' }}>
        Checklist padrão das ordens de serviço: toda OS nova nasce com os procedimentos ativos,
        nesta ordem. Selecione uma linha para movê-la.
      </p>

      <GrupoBotoes style={{ marginBottom: '0.75rem' }}>
        <Botao
          type="button"
          $variante="secundario"
          disabled={!selecionadoAtivo || indiceSelecionado <= 0}
          onClick={() => mover(-1)}
        >
          ▲ Mover para cima
        </Botao>
        <Botao
          type="button"
          $variante="secundario"
          disabled={!selecionadoAtivo || indiceSelecionado >= ativos - 1}
          onClick={() => mover(1)}
        >
          ▼ Mover para baixo
        </Botao>
        <Botao
          type="button"
          disabled={!ordemAlterada || salvandoOrdem}
          onClick={() => void salvarOrdem()}
        >
          {salvandoOrdem ? 'Salvando…' : 'Salvar ordem'}
        </Botao>
        {ordemAlterada && (
          <Botao type="button" $variante="secundario" onClick={() => void carregar()}>
            Descartar alterações
          </Botao>
        )}
      </GrupoBotoes>

      {erro && <Alerta role="alert">{erro}</Alerta>}

      <TabelaWrapper>
        <Tabela>
          <thead>
            <tr>
              <th className="numerico">Ordem</th>
              <th className="numerico">Código</th>
              <th>Procedimento</th>
              <th>Criação</th>
              <th>Edição</th>
              <th className="numerico">Código Usuário</th>
              <th>Status</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {dados.map((item, indice) => (
              <TrSelecionavel
                key={item.codProcedimento}
                className={classeLinha(item)}
                $selecionado={selecionado === item.codProcedimento}
                onClick={() =>
                  setSelecionado((atual) =>
                    atual === item.codProcedimento ? null : item.codProcedimento
                  )
                }
              >
                <td className="numerico">{item.isActive ? indice + 1 : '—'}</td>
                <td className="numerico">{item.codProcedimento}</td>
                <td>
                  <InfoBlock title={item.procedimento}>{item.procedimento}</InfoBlock>
                </td>
                <td>
                  <InfoBlock>{formatarData(item.dtCriacao)}</InfoBlock>
                </td>
                <td>
                  <InfoBlock>{formatarData(item.dtEdicao)}</InfoBlock>
                </td>
                <td className="numerico">{item.codUser ?? '-'}</td>
                <td>{item.isActive ? 'Ativo' : 'Inativo'}</td>
                <td>
                  <GrupoBotoes>
                    <Botao
                      $variante="secundario"
                      onClick={(evento) => {
                        evento.stopPropagation();
                        setEditando(item);
                      }}
                    >
                      Editar
                    </Botao>
                    {item.isActive && (
                      <Botao
                        $variante="perigo"
                        onClick={(evento) => {
                          evento.stopPropagation();
                          void excluir(item.codProcedimento);
                        }}
                      >
                        Excluir
                      </Botao>
                    )}
                  </GrupoBotoes>
                </td>
              </TrSelecionavel>
            ))}
          </tbody>
        </Tabela>
      </TabelaWrapper>

      {editando !== null && (
        <ProcedimentoForm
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
