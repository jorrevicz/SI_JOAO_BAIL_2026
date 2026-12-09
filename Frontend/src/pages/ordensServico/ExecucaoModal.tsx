import { useEffect, useState } from 'react';
import { ApiError } from '../../services/api';
import { ordensServicoService, type OrdemServico } from '../../services/ordensServico';
import { servicosService } from '../../services/servicos';
import { pecasService } from '../../services/pecas';
import {
  FormModal,
  FormSecao,
  FormCampo,
  FormAcoes,
  Botao,
  GrupoBotoes,
  TabelaWrapper,
  Tabela,
} from './style';
import { InfoBlock } from '../../components/tabela/style';
import { ServicoOdSForm, type ServicoOdSLocal } from './ServicoOdSForm';
import { SubstituirPecaOdSForm, type SubstituirPecaOdSLocal } from './SubstituirPecaOdSForm';

interface Props {
  os: OrdemServico;
  onSalvo: () => void;
  onCancelar: () => void;
}

export default function ExecucaoModal({ os, onSalvo, onCancelar }: Props) {
  'use no memo';
  const [valoresLancados, setValoresLancados] = useState(new Map<number, string>());
  const [servicos, setServicos] = useState<ServicoOdSLocal[]>([]);
  const [substituicaoPecas, setSubstituicaoPecas] = useState<SubstituirPecaOdSLocal[]>([]);
  // A substituição é opcional: só peças com orçamento aprovado no diagnóstico podem ser
  // substituídas, e nem toda OS tem alguma.
  const [codigosPecasAprovadas, setCodigosPecasAprovadas] = useState<Set<number>>(new Set());
  const [haviaSubstituicoes, setHaviaSubstituicoes] = useState(false);
  const [obsTecnica, setObsTecnica] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    async function CarregarDados() {
      const [detalhe, catalogoServicos, catalogoPecas] = await Promise.all([
        ordensServicoService.obter(os.numOdS),
        servicosService.listar({ limit: 100 }),
        pecasService.listar({ limit: 100 }),
      ]);

      const nomesServicoMap: Record<number, string> = {};
      catalogoServicos.forEach((servico) => {
        nomesServicoMap[servico.codServico] = servico.servico;
      });

      const nomesPecaMap: Record<number, string> = {};
      catalogoPecas.forEach((peca) => {
        nomesPecaMap[peca.codPeca] = peca.peca;
      });

      setObsTecnica(detalhe.obsTecnica ?? '');

      setValoresLancados(
        new Map(detalhe.servicos.map((item) => [item.codServico, item.vlrUnitario]))
      );

      setServicos(
        detalhe.servicos.map((item) => {
          return {
            _uid: `${item.codServico}`,
            codServico: item.codServico,
            nomeServico: nomesServicoMap[item.codServico] ?? String(item.codServico),
            valorUnitario: item.vlrUnitario,
            // O responsável vem da própria execução (ServicosOdS), não do catálogo.
            codFuncionario: item.codFuncionario,
            nomeFuncionario: item.funcionario ?? String(item.codFuncionario),
            qtdServico: item.qtdServico,
          };
        })
      );

      setSubstituicaoPecas(
        detalhe.substituicaoPecas.map((item) => ({
          _uid: `${item.codPeca}`,
          codPeca: item.codPeca,
          nomePeca: nomesPecaMap[item.codPeca] ?? String(item.codPeca),
          qtdPeca: item.qtdPeca,
          vlrUnitarioPeca: Number(item.vlrUnitarioPeca),
        }))
      );
      setHaviaSubstituicoes(detalhe.substituicaoPecas.length > 0);
      setCodigosPecasAprovadas(
        new Set(detalhe.orcamentoPecas.filter((item) => item.aprovado).map((item) => item.codPeca))
      );

      setCarregando(false);
    }

    CarregarDados().catch((err: Error) => {
      setErro(err.message);
      setCarregando(false);
    });
  }, [os.numOdS]);

  const HandleAdicionarServico = (item: ServicoOdSLocal) => {
    // Serviço já lançado mantém o preço gravado, mesmo se for adicionado de novo.
    const valorUnitario = valoresLancados.get(item.codServico) ?? item.valorUnitario;

    setServicos((anterior) => [
      ...anterior.filter((existente) => existente.codServico !== item.codServico),
      { ...item, valorUnitario },
    ]);
  };

  const HandleRemoverServico = (uid: string) => {
    setServicos((anterior) => anterior.filter((item) => item._uid !== uid));
  };

  const HandleAdicionarPecaSubstituida = (item: SubstituirPecaOdSLocal) => {
    setSubstituicaoPecas((anterior) => [
      ...anterior.filter((existente) => existente.codPeca !== item.codPeca),
      item,
    ]);
  };

  const HandleRemoverPecaSubstituida = (uid: string) => {
    setSubstituicaoPecas((anterior) => anterior.filter((item) => item._uid !== uid));
  };

  const CalcularValorTotal = (item: ServicoOdSLocal) =>
    (Number(item.valorUnitario) * item.qtdServico).toFixed(2);

  // Enter num campo (código, quantidade…) não salva a execução: ela só é salva pelo botão,
  // depois de tudo preenchido — inclusive as observações técnicas, que não podem ser
  // editadas depois (a ação Execução some da listagem).
  const BloquearEnter = (evento: React.KeyboardEvent) => {
    if (evento.key === 'Enter' && (evento.target as HTMLElement).tagName === 'INPUT') {
      evento.preventDefault();
    }
  };

  const submit = async (evento: React.SyntheticEvent) => {
    evento.preventDefault();

    if (
      !obsTecnica.trim() &&
      !window.confirm(
        'Salvar a execução sem observações técnicas? Depois de salva, a execução não pode ser editada.'
      )
    ) {
      return;
    }

    setSalvando(true);
    setErro('');

    try {
      await ordensServicoService.registrarExecucao(os.numOdS, {
        servicos: servicos.map((item) => ({
          codServico: item.codServico,
          qtdServico: item.qtdServico,
          codFuncionario: item.codFuncionario,
        })),
        obsTecnica: obsTecnica || null,
      });

      // Sem substituição antes nem agora, não há o que reconciliar.
      if (haviaSubstituicoes || substituicaoPecas.length > 0) {
        await ordensServicoService.registrarSubstituicaoPecas(os.numOdS, {
          pecas: substituicaoPecas.map((item) => ({
            codPeca: item.codPeca,
            qtdPeca: item.qtdPeca,
            vlrUnitarioPeca: item.vlrUnitarioPeca,
          })),
        });
      }

      onSalvo();
    } catch (err) {
      if (err instanceof ApiError) {
        setErro(err.message);
      } else {
        setErro((err as Error).message);
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <FormModal
      titulo={`Execução da OS ${os.numOdS}`}
      erro={erro}
      onFechar={onCancelar}
      onSubmit={submit}
    >
      <div onKeyDown={BloquearEnter} style={{ display: 'contents' }}>
        <div>
          <h4 style={{ marginBottom: '0.75rem', fontWeight: 600 }}>Serviços executados</h4>
          <ServicoOdSForm onAdicionar={HandleAdicionarServico} />
          {servicos.length > 0 && (
            <TabelaWrapper style={{ marginTop: '0.75rem', height: 'auto', maxHeight: '200px' }}>
              <Tabela>
                <thead>
                  <tr>
                    <th className="numerico">Código do Serviço</th>
                    <th>Descrição</th>
                    <th>Técnico</th>
                    <th className="numerico">Quantidade</th>
                    <th className="numerico">Valor Total</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {servicos.map((item) => (
                    <tr key={item._uid}>
                      <td className="numerico">{item.codServico}</td>
                      <td>
                        <InfoBlock title={item.nomeServico}>{item.nomeServico}</InfoBlock>
                      </td>
                      <td>
                        <InfoBlock title={item.nomeFuncionario}>{item.nomeFuncionario}</InfoBlock>
                      </td>
                      <td className="numerico">{item.qtdServico}</td>
                      <td className="numerico">{CalcularValorTotal(item)}</td>
                      <td>
                        <GrupoBotoes>
                          <Botao
                            type="button"
                            $variante="perigo"
                            onClick={() => HandleRemoverServico(item._uid)}
                          >
                            Excluir
                          </Botao>
                        </GrupoBotoes>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Tabela>
            </TabelaWrapper>
          )}
        </div>

        <div>
          <h4 style={{ marginBottom: '0.75rem', fontWeight: 600 }}>Peças substituídas</h4>
          {codigosPecasAprovadas.size > 0 ? (
            <SubstituirPecaOdSForm
              codigosPecasAprovadas={codigosPecasAprovadas}
              onAdicionar={HandleAdicionarPecaSubstituida}
            />
          ) : (
            !carregando && (
              <p style={{ fontSize: '0.875rem' }}>
                Nenhuma peça aprovada no orçamento desta OS — não há substituição a registrar.
              </p>
            )
          )}
          {substituicaoPecas.length > 0 && (
            <TabelaWrapper style={{ marginTop: '0.75rem', height: 'auto', maxHeight: '200px' }}>
              <Tabela>
                <thead>
                  <tr>
                    <th className="numerico">Código da Peça</th>
                    <th>Peça</th>
                    <th className="numerico">Quantidade</th>
                    <th className="numerico">Valor Unitário</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {substituicaoPecas.map((item) => (
                    <tr key={item._uid}>
                      <td className="numerico">{item.codPeca}</td>
                      <td>
                        <InfoBlock title={item.nomePeca}>{item.nomePeca}</InfoBlock>
                      </td>
                      <td className="numerico">{item.qtdPeca}</td>
                      <td className="numerico">{item.vlrUnitarioPeca.toFixed(2)}</td>
                      <td>
                        <GrupoBotoes>
                          <Botao
                            type="button"
                            $variante="perigo"
                            onClick={() => HandleRemoverPecaSubstituida(item._uid)}
                          >
                            Excluir
                          </Botao>
                        </GrupoBotoes>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Tabela>
            </TabelaWrapper>
          )}
        </div>

        <FormSecao>
          <FormCampo label="Observações técnicas" colunas={12} htmlFor="obsTecnica">
            <textarea
              id="obsTecnica"
              value={obsTecnica}
              onChange={(evento) => setObsTecnica(evento.target.value.toUpperCase())}
              maxLength={244}
            />
          </FormCampo>
        </FormSecao>
      </div>

      <FormAcoes>
        <Botao type="button" $variante="secundario" onClick={onCancelar}>
          Cancelar
        </Botao>
        <Botao type="submit" disabled={salvando || carregando}>
          {salvando ? 'Salvando…' : 'Salvar execução'}
        </Botao>
      </FormAcoes>
    </FormModal>
  );
}
