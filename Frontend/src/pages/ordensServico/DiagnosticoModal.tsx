import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../services/api';
import {
  ordensServicoService,
  type OrdemServico,
  type EquipamentoInput,
} from '../../services/ordensServico';
import { procedimentosService } from '../../services/procedimentos';
import { pecasService } from '../../services/pecas';
import { CaixaSelecao } from '../../components/caixaSelecao';
import {
  FormModal,
  FormSecao,
  FormCampo,
  FormAcoes,
  Botao,
  GrupoBotoes,
  TabelaWrapper,
  Tabela,
  ErroCampo,
} from './style';
import { OrcamentoPecaOdSForm, type OrcamentoPecaOdSLocal } from './OrcamentoPecaOdSForm';
import { ResumoOrcamentoPecas } from './ResumoOrcamentoPecas';
import { InfoBlock } from '../compras/style';

interface ProcedimentoChecagemLocal {
  codProcedimento: number;
  nomeProcedimento: string;
  posicao: string;
  checagem: boolean;
  dthFim: string;
  obsProcedimento: string;
}

const FICHA_EQUIPAMENTO_VAZIA: EquipamentoInput = {
  equipamento: '',
  grupoUser: '',
  soEq: '',
  socketEq: '',
  memoriaRam: '',
  tipoOffice: '',
  placaMae: '',
  bios: '',
  capacidadeRam: '',
  possuiSSD: false,
  possuiHD: false,
  capacidadeArmz: '',
  usoArmz: '',
};

interface Props {
  os: OrdemServico;
  onSalvo: () => void;
  onCancelar: () => void;
}

export default function DiagnosticoModal({ os, onSalvo, onCancelar }: Props) {
  'use no memo';
  // Diagnóstico já registrado: a edição só serve para marcar a aprovação das peças pendentes.
  const somenteAprovacao = os.dtAtendimento !== null;
  const [codigosPendentesAoAbrir, setCodigosPendentesAoAbrir] = useState<Set<number>>(new Set());
  const [historicoManutencao, setHistoricoManutencao] = useState('');
  const [procedimentos, setProcedimentos] = useState<ProcedimentoChecagemLocal[]>([]);
  const [orcamentoPecas, setOrcamentoPecas] = useState<OrcamentoPecaOdSLocal[]>([]);
  const [equipamento, setEquipamento] = useState<EquipamentoInput>(FICHA_EQUIPAMENTO_VAZIA);
  const [erro, setErro] = useState('');
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    async function CarregarDados() {
      const [detalhe, catalogoProcedimentos, catalogoPecas] = await Promise.all([
        ordensServicoService.obter(os.numOdS),
        procedimentosService.listar({ limit: 100 }),
        pecasService.listar({ limit: 100 }),
      ]);

      const nomesProcedimentoMap: Record<number, string> = {};
      catalogoProcedimentos.forEach((procedimento) => {
        nomesProcedimentoMap[procedimento.codProcedimento] = procedimento.procedimento;
      });

      const nomesPecaMap: Record<number, string> = {};
      catalogoPecas.forEach((peca) => {
        nomesPecaMap[peca.codPeca] = peca.peca;
      });

      // <input type="datetime-local"> exige "AAAA-MM-DDTHH:mm"; os dígitos são os de UTC (RNF14).
      const agora = new Date().toISOString().slice(0, 16);

      setHistoricoManutencao(detalhe.historicoManutencao ?? '');

      if (detalhe.equipamento) {
        setEquipamento({
          equipamento: detalhe.equipamento.equipamento,
          grupoUser: detalhe.equipamento.grupoUser ?? '',
          soEq: detalhe.equipamento.soEq,
          socketEq: detalhe.equipamento.socketEq,
          memoriaRam: detalhe.equipamento.memoriaRam,
          tipoOffice: detalhe.equipamento.tipoOffice,
          placaMae: detalhe.equipamento.placaMae,
          bios: detalhe.equipamento.bios,
          capacidadeRam: detalhe.equipamento.capacidadeRam,
          possuiSSD: detalhe.equipamento.possuiSSD,
          possuiHD: detalhe.equipamento.possuiHD,
          capacidadeArmz: detalhe.equipamento.capacidadeArmz,
          usoArmz: detalhe.equipamento.usoArmz,
        });
      }

      setProcedimentos(
        [...detalhe.procedimentos]
          .sort((a, b) => a.ordem - b.ordem)
          .map((item) => ({
            codProcedimento: item.codProcedimento,
            nomeProcedimento:
              nomesProcedimentoMap[item.codProcedimento] ?? String(item.codProcedimento),
            posicao: item.posicao ?? '',
            checagem: item.checagem ?? false,
            dthFim: item.dthFim ? item.dthFim.slice(0, 16) : agora,
            obsProcedimento: item.obsProcedimento ?? '',
          }))
      );
      setOrcamentoPecas(
        detalhe.orcamentoPecas.map((item) => ({
          _uid: `${item.codPeca}`,
          codPeca: item.codPeca,
          nomePeca: nomesPecaMap[item.codPeca] ?? String(item.codPeca),
          vlrPv: item.vlrPv,
          aprovado: item.aprovado,
        }))
      );
      setCodigosPendentesAoAbrir(
        new Set(detalhe.orcamentoPecas.filter((item) => !item.aprovado).map((item) => item.codPeca))
      );
      setCarregando(false);
    }

    CarregarDados().catch((err: Error) => {
      setErro(err.message);
      setCarregando(false);
    });
  }, [os.numOdS]);

  const HandleAtualizarProcedimento = (
    codProcedimento: number,
    campo: Partial<ProcedimentoChecagemLocal>
  ) => {
    setProcedimentos((anterior) =>
      anterior.map((item) =>
        item.codProcedimento === codProcedimento ? { ...item, ...campo } : item
      )
    );
  };

  const HandleAdicionarPeca = (item: OrcamentoPecaOdSLocal) => {
    setOrcamentoPecas((anterior) => [
      ...anterior.filter((existente) => existente.codPeca !== item.codPeca),
      item,
    ]);
  };

  // Decisão do cliente sobre a peça: gravada junto com o diagnóstico ao salvar.
  const HandleAprovarPeca = (uid: string, aprovado: boolean) => {
    setOrcamentoPecas((anterior) =>
      anterior.map((item) => (item._uid === uid ? { ...item, aprovado } : item))
    );
  };

  const HandleRemoverPeca = (uid: string) => {
    setOrcamentoPecas((anterior) => anterior.filter((item) => item._uid !== uid));
  };

  // O erro da ficha fica no alto do modal: ao recebê-lo, a seção é trazida à vista (senão o
  // botão Salvar só "pisca" lá embaixo, sem mostrar o porquê).
  const secaoEquipamento = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (errosCampo.equipamento) {
      secaoEquipamento.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [errosCampo.equipamento]);

  const HandleAtualizarEquipamento = (campo: Partial<EquipamentoInput>) => {
    setEquipamento((anterior) => ({ ...anterior, ...campo }));
  };

  // A ficha é opcional: sem nenhum campo preenchido ela não é enviada. Preenchida só em
  // parte, o Backend (Zod) rejeita e a mensagem aparece na seção.
  const fichaEquipamentoPreenchida = Object.values(equipamento).some((valor) =>
    typeof valor === 'boolean' ? valor : valor.trim() !== ''
  );

  const procedimentosPendentes = procedimentos.filter(
    (item) => !item.dthFim || (!item.checagem && !item.obsProcedimento.trim())
  );
  const podeSalvar = procedimentos.length === 0 || procedimentosPendentes.length === 0;

  const submit = async (evento: React.SyntheticEvent) => {
    evento.preventDefault();

    if (!podeSalvar) {
      return;
    }

    setSalvando(true);
    setErro('');
    setErrosCampo({});

    try {
      await ordensServicoService.registrarDiagnostico(os.numOdS, {
        historicoManutencao: historicoManutencao || null,
        procedimentos: procedimentos.map((item) => ({
          codProcedimento: item.codProcedimento,
          posicao: item.posicao || null,
          checagem: item.checagem,
          dthFim: `${item.dthFim}Z`,
          obsProcedimento: item.obsProcedimento || null,
        })),
        orcamentoPecas: orcamentoPecas.map((item) => ({
          codPeca: item.codPeca,
          vlrPv: item.vlrPv,
          aprovado: item.aprovado,
        })),
        equipamento: fichaEquipamentoPreenchida
          ? { ...equipamento, grupoUser: equipamento.grupoUser || null }
          : null,
      });

      onSalvo();
    } catch (err) {
      if (err instanceof ApiError && err.erros) {
        setErrosCampo(err.erros);
      } else {
        setErro((err as Error).message);
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <FormModal
      titulo={
        somenteAprovacao
          ? `Editar diagnóstico da OS ${os.numOdS}`
          : `Diagnóstico da OS ${os.numOdS}`
      }
      erro={erro || errosCampo.procedimentos}
      onFechar={onCancelar}
      onSubmit={submit}
    >
      {/* Na edição, equipamento, checklist e histórico ficam bloqueados ( o fieldset desabilita
          todos os campos de uma vez; display: contents mantém o layout ). */}
      <fieldset
        disabled={somenteAprovacao}
        style={{ display: 'contents', border: 0, margin: 0, padding: 0 }}
      >
        <div ref={secaoEquipamento}>
          <h4 style={{ marginBottom: '0.75rem', fontWeight: 600 }}>Equipamento</h4>
          {fichaEquipamentoPreenchida && (
            <p style={{ marginBottom: '0.75rem' }}>
              A ficha é opcional, mas, começada, os campos marcados com * são obrigatórios.
            </p>
          )}
          <FormSecao>
            <FormCampo
              label="Equipamento"
              obrigatorio={fichaEquipamentoPreenchida}
              colunas={6}
              htmlFor="equipamento"
            >
              <input
                id="equipamento"
                required={fichaEquipamentoPreenchida}
                value={equipamento.equipamento}
                onChange={(evento) =>
                  HandleAtualizarEquipamento({ equipamento: evento.target.value.toUpperCase() })
                }
                maxLength={80}
              />
            </FormCampo>

            <FormCampo label="Grupo de usuários (rede)" colunas={6} htmlFor="grupoUser">
              <input
                id="grupoUser"
                value={equipamento.grupoUser ?? ''}
                onChange={(evento) =>
                  HandleAtualizarEquipamento({ grupoUser: evento.target.value.toUpperCase() })
                }
                maxLength={40}
              />
            </FormCampo>

            <FormCampo
              label="Sistema operacional"
              obrigatorio={fichaEquipamentoPreenchida}
              colunas={3}
              htmlFor="soEq"
            >
              <input
                id="soEq"
                required={fichaEquipamentoPreenchida}
                value={equipamento.soEq}
                onChange={(evento) =>
                  HandleAtualizarEquipamento({ soEq: evento.target.value.toUpperCase() })
                }
                maxLength={20}
              />
            </FormCampo>

            <FormCampo
              label="Socket"
              obrigatorio={fichaEquipamentoPreenchida}
              colunas={3}
              htmlFor="socketEq"
            >
              <input
                id="socketEq"
                required={fichaEquipamentoPreenchida}
                value={equipamento.socketEq}
                onChange={(evento) =>
                  HandleAtualizarEquipamento({ socketEq: evento.target.value.toUpperCase() })
                }
                maxLength={15}
              />
            </FormCampo>

            <FormCampo
              label="Memória RAM"
              obrigatorio={fichaEquipamentoPreenchida}
              colunas={3}
              htmlFor="memoriaRam"
            >
              <input
                id="memoriaRam"
                required={fichaEquipamentoPreenchida}
                value={equipamento.memoriaRam}
                onChange={(evento) =>
                  HandleAtualizarEquipamento({ memoriaRam: evento.target.value.toUpperCase() })
                }
                maxLength={15}
              />
            </FormCampo>

            <FormCampo
              label="Office"
              obrigatorio={fichaEquipamentoPreenchida}
              colunas={3}
              htmlFor="tipoOffice"
            >
              <input
                id="tipoOffice"
                required={fichaEquipamentoPreenchida}
                value={equipamento.tipoOffice}
                onChange={(evento) =>
                  HandleAtualizarEquipamento({ tipoOffice: evento.target.value.toUpperCase() })
                }
                maxLength={15}
              />
            </FormCampo>

            <FormCampo
              label="Placa-mãe"
              obrigatorio={fichaEquipamentoPreenchida}
              colunas={4}
              htmlFor="placaMae"
            >
              <input
                id="placaMae"
                required={fichaEquipamentoPreenchida}
                value={equipamento.placaMae}
                onChange={(evento) =>
                  HandleAtualizarEquipamento({ placaMae: evento.target.value.toUpperCase() })
                }
                maxLength={20}
              />
            </FormCampo>

            <FormCampo
              label="BIOS"
              obrigatorio={fichaEquipamentoPreenchida}
              colunas={4}
              htmlFor="bios"
            >
              <input
                id="bios"
                required={fichaEquipamentoPreenchida}
                value={equipamento.bios}
                onChange={(evento) =>
                  HandleAtualizarEquipamento({ bios: evento.target.value.toUpperCase() })
                }
                maxLength={15}
              />
            </FormCampo>

            <FormCampo
              label="Capacidade de RAM"
              obrigatorio={fichaEquipamentoPreenchida}
              colunas={4}
              htmlFor="capacidadeRam"
            >
              <input
                id="capacidadeRam"
                required={fichaEquipamentoPreenchida}
                value={equipamento.capacidadeRam}
                onChange={(evento) =>
                  HandleAtualizarEquipamento({ capacidadeRam: evento.target.value.toUpperCase() })
                }
                maxLength={10}
              />
            </FormCampo>

            <FormCampo
              label="Capacidade de armazenamento"
              obrigatorio={fichaEquipamentoPreenchida}
              colunas={4}
              htmlFor="capacidadeArmz"
            >
              <input
                id="capacidadeArmz"
                required={fichaEquipamentoPreenchida}
                value={equipamento.capacidadeArmz}
                onChange={(evento) =>
                  HandleAtualizarEquipamento({ capacidadeArmz: evento.target.value.toUpperCase() })
                }
                maxLength={8}
              />
            </FormCampo>

            <FormCampo
              label="Uso de armazenamento"
              obrigatorio={fichaEquipamentoPreenchida}
              colunas={4}
              htmlFor="usoArmz"
            >
              <input
                id="usoArmz"
                required={fichaEquipamentoPreenchida}
                value={equipamento.usoArmz}
                onChange={(evento) =>
                  HandleAtualizarEquipamento({ usoArmz: evento.target.value.toUpperCase() })
                }
                maxLength={8}
                placeholder="Ex.: 50%"
              />
            </FormCampo>

            <FormCampo label="Possui SSD" colunas={2}>
              <CaixaSelecao
                value={equipamento.possuiSSD}
                onChange={(novoValor) => HandleAtualizarEquipamento({ possuiSSD: novoValor })}
              />
            </FormCampo>

            <FormCampo label="Possui HD" colunas={2}>
              <CaixaSelecao
                value={equipamento.possuiHD}
                onChange={(novoValor) => HandleAtualizarEquipamento({ possuiHD: novoValor })}
              />
            </FormCampo>
          </FormSecao>
          {errosCampo.equipamento && <ErroCampo>{errosCampo.equipamento}</ErroCampo>}
        </div>

        <div>
          <h4 style={{ marginBottom: '0.75rem', fontWeight: 600 }}>Checklist de procedimentos</h4>
          {!carregando && procedimentos.length === 0 && (
            <p style={{ fontSize: '0.875rem' }}>Nenhum procedimento definido para esta OS.</p>
          )}
          {procedimentos.length > 0 && (
            <TabelaWrapper style={{ marginTop: '0.75rem', height: 'auto', maxHeight: '320px' }}>
              <Tabela>
                <thead>
                  <tr>
                    <th>Procedimento</th>
                    <th>Data de finalização</th>
                    <th>Posição</th>
                    <th>Checagem confirmada?</th>
                    <th>Observação</th>
                  </tr>
                </thead>
                <tbody>
                  {procedimentos.map((item) => (
                    <tr key={item.codProcedimento}>
                      <td>
                        <InfoBlock title={item.nomeProcedimento}>{item.nomeProcedimento}</InfoBlock>
                      </td>
                      <td>
                        <input
                          type="datetime-local"
                          value={item.dthFim}
                          onChange={(evento) =>
                            HandleAtualizarProcedimento(item.codProcedimento, {
                              dthFim: evento.target.value,
                            })
                          }
                        />
                      </td>
                      <td>
                        <input
                          value={item.posicao}
                          onChange={(evento) =>
                            HandleAtualizarProcedimento(item.codProcedimento, {
                              posicao: evento.target.value.toUpperCase(),
                            })
                          }
                          maxLength={8}
                        />
                      </td>
                      <td>
                        <CaixaSelecao
                          value={item.checagem}
                          onChange={(novoValor) =>
                            HandleAtualizarProcedimento(item.codProcedimento, {
                              checagem: novoValor,
                            })
                          }
                        />
                      </td>
                      <td style={{ display: 'table-cell' }}>
                        <input
                          value={item.obsProcedimento}
                          onChange={(evento) =>
                            HandleAtualizarProcedimento(item.codProcedimento, {
                              obsProcedimento: evento.target.value.toUpperCase(),
                            })
                          }
                          maxLength={244}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Tabela>
            </TabelaWrapper>
          )}
        </div>

        <FormSecao>
          <FormCampo
            label="Histórico de manutenção"
            colunas={12}
            htmlFor="historicoManutencao"
            erro={errosCampo.historicoManutencao}
          >
            <textarea
              id="historicoManutencao"
              value={historicoManutencao}
              onChange={(evento) => setHistoricoManutencao(evento.target.value.toUpperCase())}
              maxLength={2000}
            />
          </FormCampo>
        </FormSecao>
      </fieldset>

      <div>
        <h4 style={{ marginBottom: '0.75rem', fontWeight: 600 }}>Orçamento de peças</h4>
        {!somenteAprovacao && <OrcamentoPecaOdSForm onAdicionar={HandleAdicionarPeca} />}
        {orcamentoPecas.length > 0 && (
          <TabelaWrapper style={{ marginTop: '0.75rem', height: 'auto', maxHeight: '200px' }}>
            <Tabela>
              <thead>
                <tr>
                  <th className="numerico">Código da Peça</th>
                  <th>Peça</th>
                  <th className="numerico">Valor de Venda</th>
                  <th>Aprovada pelo cliente?</th>
                  {!somenteAprovacao && <th>Ações</th>}
                </tr>
              </thead>
              <tbody>
                {orcamentoPecas.map((item) => (
                  <tr key={item._uid}>
                    <td className="numerico">{item.codPeca}</td>
                    <td>
                      <InfoBlock title={item.nomePeca}>{item.nomePeca}</InfoBlock>
                    </td>
                    <td className="numerico">{item.vlrPv}</td>
                    <td>
                      <CaixaSelecao
                        value={item.aprovado}
                        // Na edição, só a decisão das peças ainda pendentes pode ser marcada.
                        desabilitado={
                          somenteAprovacao && !codigosPendentesAoAbrir.has(item.codPeca)
                        }
                        onChange={(novoValor) => HandleAprovarPeca(item._uid, novoValor)}
                      />
                    </td>
                    {!somenteAprovacao && (
                      <td>
                        <GrupoBotoes>
                          <Botao
                            type="button"
                            $variante="perigo"
                            onClick={() => HandleRemoverPeca(item._uid)}
                          >
                            Excluir
                          </Botao>
                        </GrupoBotoes>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Tabela>
          </TabelaWrapper>
        )}
        <ResumoOrcamentoPecas pecas={orcamentoPecas} />
      </div>

      <FormAcoes>
        <Botao type="button" $variante="secundario" onClick={onCancelar}>
          Cancelar
        </Botao>
        <Botao type="submit" disabled={salvando || carregando || !podeSalvar}>
          {salvando ? 'Salvando…' : 'Salvar diagnóstico'}
        </Botao>
      </FormAcoes>
    </FormModal>
  );
}
