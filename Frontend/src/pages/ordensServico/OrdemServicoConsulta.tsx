import { useEffect, useState } from 'react';
import { ordensServicoService, type OrdemServicoDetalhe } from '../../services/ordensServico';
import { clientesService, type Cliente } from '../../services/clientes';
import { procedimentosService } from '../../services/procedimentos';
import { servicosService, type Servico } from '../../services/servicos';
import { pecasService } from '../../services/pecas';
import { CaixaSelecao } from '../../components/caixaSelecao';
import { formatarDataHora } from '../../utils/formatters';
import { ResumoOrcamentoPecas } from './ResumoOrcamentoPecas';
import {
  FormModal,
  FormSecao,
  FormCampo,
  FormAcoes,
  Botao,
  TabelaWrapper,
  Tabela,
  Alerta,
} from './style';
import { InfoBlock } from '../../components/tabela/style';

interface Props {
  numOdS: number;
  onFechar: () => void;
}

interface DadosConsulta {
  os: OrdemServicoDetalhe;
  cliente: Cliente;
  procedimentos: Record<number, string>;
  servicos: Record<number, Servico>;
  pecas: Record<number, string>;
}

const ESTILO_TABELA = { height: 'auto', maxHeight: '240px' };

const dataHoraOuVazio = (iso: string | null) => (iso ? formatarDataHora(iso) : '');

const simOuNao = (valor: boolean | null) => (valor === null ? '—' : valor ? 'Sim' : 'Não');

function Texto({
  rotulo,
  valor,
  colunas,
}: {
  rotulo: string;
  valor: string | number | null;
  colunas: number;
}) {
  return (
    <FormCampo label={rotulo} colunas={colunas}>
      <input aria-label={rotulo} value={valor ?? ''} disabled readOnly />
    </FormCampo>
  );
}

function TextoLongo({ rotulo, valor }: { rotulo: string; valor: string | null }) {
  return (
    <FormCampo label={rotulo} colunas={12}>
      <textarea aria-label={rotulo} value={valor ?? ''} rows={2} disabled readOnly />
    </FormCampo>
  );
}

function Titulo({ children }: { children: string }) {
  return <h4 style={{ fontWeight: 600 }}>{children}</h4>;
}

function TabelaSomenteLeitura({
  colunas,
  linhas,
  vazio,
}: {
  colunas: string[];
  linhas: (string | number)[][];
  vazio: string;
}) {
  if (linhas.length === 0) {
    return <p style={{ fontSize: '0.875rem' }}>{vazio}</p>;
  }

  return (
    <TabelaWrapper style={ESTILO_TABELA}>
      <Tabela>
        <thead>
          <tr>
            {colunas.map((coluna) => (
              <th key={coluna}>{coluna}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => (
            // A primeira coluna é o código do item, único dentro de cada lista da OS.
            <tr key={linha[0]}>
              {linha.map((valor, indice) => (
                <td key={colunas[indice]}>
                  {typeof valor === 'string' ? <InfoBlock title={valor}>{valor}</InfoBlock> : valor}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </Tabela>
    </TabelaWrapper>
  );
}

// Consulta da Ordem de Serviço: o formulário completo (abertura, diagnóstico e execução),
// somente leitura.
export default function OrdemServicoConsulta({ numOdS, onFechar }: Props) {
  const [dados, setDados] = useState<DadosConsulta | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    let ativo = true;

    async function CarregarDados() {
      const [os, catalogoProcedimentos, catalogoServicos, catalogoPecas] = await Promise.all([
        ordensServicoService.obter(numOdS),
        procedimentosService.listar({ limit: 100 }),
        servicosService.listar({ limit: 100 }),
        pecasService.listar({ limit: 100 }),
      ]);
      const cliente = await clientesService.obter(os.codCliente);

      if (ativo) {
        setDados({
          os,
          cliente,
          procedimentos: Object.fromEntries(
            catalogoProcedimentos.map((item) => [item.codProcedimento, item.procedimento])
          ),
          servicos: Object.fromEntries(catalogoServicos.map((item) => [item.codServico, item])),
          pecas: Object.fromEntries(catalogoPecas.map((item) => [item.codPeca, item.peca])),
        });
      }
    }

    CarregarDados().catch((err: Error) => {
      if (ativo) {
        setErro(err.message);
      }
    });

    return () => {
      ativo = false;
    };
  }, [numOdS]);

  const renderizarFormulario = ({ os, cliente, procedimentos, servicos, pecas }: DadosConsulta) => {
    const equipamento = os.equipamento;

    return (
      <>
        <FormSecao>
          <Texto rotulo="Código da OS" valor={os.numOdS} colunas={1} />
          <Texto rotulo="Situação" valor={os.situacao} colunas={3} />
          <Texto rotulo="Tipo da OS" valor={os.tipoOdS} colunas={2.5} />
        </FormSecao>

        <FormSecao>
          <Texto rotulo="Código do cliente" valor={os.codCliente} colunas={1} />
          <Texto rotulo="Cliente" valor={cliente.cliente} colunas={4} />
          <Texto rotulo="Fone" valor={cliente.foneCl} colunas={1.8} />
        </FormSecao>

        <FormSecao>
          <Texto rotulo="Endereço" valor={cliente.enderecoCl} colunas={6} />
        </FormSecao>

        <FormSecao>
          <Texto rotulo="Atendente" valor={os.atendente} colunas={4} />
          <Texto rotulo="Solicitante" valor={os.solicitante} colunas={4} />
          <Texto rotulo="Entregue para" valor={os.entreguePara} colunas={4} />
        </FormSecao>

        <FormSecao>
          <Texto
            rotulo="Data de atendimento"
            valor={dataHoraOuVazio(os.dtAtendimento)}
            colunas={2}
          />
          <Texto rotulo="Data de execução" valor={dataHoraOuVazio(os.dtExecucao)} colunas={2} />
          <Texto rotulo="Criação" valor={formatarDataHora(os.dtCriacao)} colunas={2} />
          <Texto rotulo="Edição" valor={formatarDataHora(os.dtEdicao)} colunas={2} />
        </FormSecao>

        <Titulo>Aparelho</Titulo>
        <FormSecao>
          <Texto rotulo="Código do aparelho" valor={os.codAparelho} colunas={1} />
          <Texto rotulo="Nome do aparelho" valor={os.aparelho.aparelho} colunas={4} />
          <Texto rotulo="Série" valor={os.aparelho.serie} colunas={2.5} />
          <Texto rotulo="Modelo" valor={os.aparelho.modelo} colunas={4.5} />
          <Texto rotulo="Voltagem" valor={os.aparelho.voltagem} colunas={1.5} />
          <Texto rotulo="Garantia" valor={os.aparelho.garantia} colunas={3.5} />
        </FormSecao>

        <FormSecao>
          <Texto rotulo="Acessório" valor={os.acessorio} colunas={6} />
          <Texto rotulo="Defeito relatado" valor={os.defeito} colunas={6} />
          <TextoLongo rotulo="Observações de balcão" valor={os.obsBalcao} />
        </FormSecao>

        <Titulo>Serviços executados</Titulo>
        <TabelaSomenteLeitura
          vazio="Nenhum serviço registrado."
          colunas={['Código do Serviço', 'Descrição', 'Técnico', 'Quantidade', 'Valor Total']}
          linhas={os.servicos.map((item) => [
            item.codServico,
            servicos[item.codServico]?.servico ?? item.codServico,
            item.funcionario ?? item.codFuncionario,
            item.qtdServico,
            (Number(item.vlrUnitario) * item.qtdServico).toFixed(2),
          ])}
        />

        <Titulo>Peças substituídas</Titulo>
        <TabelaSomenteLeitura
          vazio="Nenhuma peça substituída."
          colunas={['Código da Peça', 'Peça', 'Quantidade', 'Valor Unitário']}
          linhas={os.substituicaoPecas.map((item) => [
            item.codPeca,
            pecas[item.codPeca] ?? item.codPeca,
            item.qtdPeca,
            item.vlrUnitarioPeca,
          ])}
        />

        <FormSecao>
          <TextoLongo rotulo="Observações técnicas" valor={os.obsTecnica} />
        </FormSecao>

        <Titulo>Equipamento</Titulo>
        <FormSecao>
          <Texto rotulo="Equipamento" valor={equipamento?.equipamento ?? null} colunas={6} />
          <Texto
            rotulo="Grupo de usuários (rede)"
            valor={equipamento?.grupoUser ?? null}
            colunas={6}
          />
          <Texto rotulo="Sistema operacional" valor={equipamento?.soEq ?? null} colunas={3} />
          <Texto rotulo="Socket" valor={equipamento?.socketEq ?? null} colunas={3} />
          <Texto rotulo="Memória RAM" valor={equipamento?.memoriaRam ?? null} colunas={3} />
          <Texto rotulo="Office" valor={equipamento?.tipoOffice ?? null} colunas={3} />
          <Texto rotulo="Placa-mãe" valor={equipamento?.placaMae ?? null} colunas={4} />
          <Texto rotulo="BIOS" valor={equipamento?.bios ?? null} colunas={4} />
          <Texto
            rotulo="Capacidade de RAM"
            valor={equipamento?.capacidadeRam ?? null}
            colunas={4}
          />
          <Texto
            rotulo="Capacidade de armazenamento"
            valor={equipamento?.capacidadeArmz ?? null}
            colunas={4}
          />
          <Texto rotulo="Uso de armazenamento" valor={equipamento?.usoArmz ?? null} colunas={4} />
          <FormCampo label="Possui SSD" colunas={2}>
            <CaixaSelecao
              value={equipamento?.possuiSSD ?? false}
              onChange={() => undefined}
              desabilitado
            />
          </FormCampo>
          <FormCampo label="Possui HD" colunas={2}>
            <CaixaSelecao
              value={equipamento?.possuiHD ?? false}
              onChange={() => undefined}
              desabilitado
            />
          </FormCampo>
        </FormSecao>

        <Titulo>Checklist de procedimentos</Titulo>
        <TabelaSomenteLeitura
          vazio="Nenhum procedimento definido."
          colunas={[
            'Ordem',
            'Procedimento',
            'Data de finalização',
            'Posição',
            'Checagem confirmada?',
            'Observação',
          ]}
          linhas={[...os.procedimentos]
            .sort((a, b) => a.ordem - b.ordem)
            .map((item) => [
              item.ordem,
              procedimentos[item.codProcedimento] ?? item.codProcedimento,
              dataHoraOuVazio(item.dthFim) || '—',
              item.posicao ?? '—',
              simOuNao(item.checagem),
              item.obsProcedimento ?? '—',
            ])}
        />

        <FormSecao>
          <TextoLongo rotulo="Histórico de manutenção" valor={os.historicoManutencao} />
        </FormSecao>

        <Titulo>Orçamento de peças</Titulo>
        <TabelaSomenteLeitura
          vazio="Nenhuma peça orçada."
          colunas={['Código da Peça', 'Peça', 'Valor de Venda', 'Aprovada pelo cliente?']}
          linhas={os.orcamentoPecas.map((item) => [
            item.codPeca,
            pecas[item.codPeca] ?? item.codPeca,
            item.vlrPv,
            simOuNao(item.aprovado),
          ])}
        />
        <ResumoOrcamentoPecas pecas={os.orcamentoPecas} />

        {os.justificativaCancelamento && (
          <FormSecao>
            <Texto
              rotulo="Justificativa do cancelamento"
              valor={os.justificativaCancelamento}
              colunas={12}
            />
          </FormSecao>
        )}

        <FormSecao>
          <FormCampo label="Status" colunas={2}>
            <CaixaSelecao value={os.isActive} onChange={() => undefined} desabilitado />
          </FormCampo>
        </FormSecao>
      </>
    );
  };

  return (
    <FormModal
      titulo={`Consultar ordem de serviço`}
      erro={erro}
      onFechar={onFechar}
      onSubmit={(evento) => evento.preventDefault()}
    >
      {dados ? renderizarFormulario(dados) : !erro && <Alerta role="status">Carregando…</Alerta>}

      <FormAcoes>
        <Botao type="button" $variante="secundario" onClick={onFechar}>
          Voltar
        </Botao>
      </FormAcoes>
    </FormModal>
  );
}
