import { useEffect, useState } from 'react';
import { ApiError } from '../../services/api';
import {
  ordensServicoService,
  type PreviaFaturamento,
  type TipoFaturamento,
} from '../../services/ordensServico';
import { vendasService } from '../../services/vendas';
import { transportadorasService } from '../../services/transportadoras';
import { condicoesPagamentoService } from '../../services/condicoesPagamento';
import { FRETE_POR_CONTA } from '../../services/notasFiscais';
import { CampoConsulta } from '../../components/campoConsulta';
import { useCampoConsulta } from '../../hooks/campoConsulta';
import { CaixaSelecao } from '../../components/caixaSelecao';
import { InfoBlock } from '../../components/tabela/style';
import { TransportadoraConsulta } from '../transportadoras/TransportadoraConsulta';
import { CondicaoPagamentoConsulta } from '../condicoesPagamento-Parcela/CondicaoPagamentoConsulta';
import { CompraParcelas } from '../compras/CompraParcelas';
import { somaParcelasEmCentavos, type ParcelaLocal } from '../compras/parcelas';
import { hojeLocalParaDataInput, paraDataInput } from '../../utils/formatters';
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

interface Props {
  previa: PreviaFaturamento;
  tipo: TipoFaturamento;
  onConcluido: () => void;
  onFechar: () => void;
}

const TITULOS: Record<TipoFaturamento, string> = {
  pecas: 'Faturar peças (NF-e de saída)',
  servicos: 'Faturar serviços (NFS-e)',
};

const paraDecimal = (valor: string) => Number(valor || 0).toFixed(2);

/**
 * Registro de venda do faturamento da OS: cliente, itens e valores vêm da OS (travados); o
 * usuário informa o documento fiscal emitido (modelo, série e número, validados como na venda),
 * a condição de pagamento (pré-preenchida com a do cliente) e as parcelas. Peças geram NF-e de
 * saída (com frete por conta) e baixam o estoque do produto vinculado; serviços geram NFS-e.
 */
export default function FaturarGrupoForm({ previa, tipo, onConcluido, onFechar }: Props) {
  const ehPecas = tipo === 'pecas';
  const grupo = ehPecas ? previa.pecas : previa.servicos;

  const [modelo, setModelo] = useState(ehPecas ? '55' : '');
  const [serie, setSerie] = useState('01');
  const [numero, setNumero] = useState('');
  const [chaveValidada, setChaveValidada] = useState(false);
  const [erroChave, setErroChave] = useState('');
  const campoTransportadora = useCampoConsulta({
    codigoInicial: null,
    buscar: transportadorasService.obter,
    codigoDe: (transportadora) => transportadora.codTransp,
    descricaoDe: (transportadora) => transportadora.transportadora,
  });
  const campoCondicao = useCampoConsulta({
    codigoInicial: previa.codCondDePag,
    buscar: condicoesPagamentoService.obter,
    codigoDe: (condicao) => condicao.codCondDePag,
    descricaoDe: (condicao) => condicao.descricao ?? '',
  });
  const [dtEmissao, setDtEmissao] = useState(hojeLocalParaDataInput());
  const [dtSaida, setDtSaida] = useState(hojeLocalParaDataInput());
  const [fretePorConta, setFretePorConta] = useState('');
  const [infoCompl, setInfoCompl] = useState(`ORDEM DE SERVIÇO ${previa.numOdS}`);
  const [parcelas, setParcelas] = useState<ParcelaLocal[]>([]);
  const [prazo, setPrazo] = useState<{ juros: string; totalAPrazo: string } | null>(null);
  const [erro, setErro] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  const liberado = parcelas.length === 0;
  const parcelasFecham =
    prazo !== null &&
    somaParcelasEmCentavos(parcelas) === Math.round(Number(prazo.totalAPrazo) * 100);
  const chaveCompleta = modelo.length === 2 && serie.length === 2 && numero.length === 9;

  const TratarErro = (err: unknown) => {
    if (err instanceof ApiError && err.erros) {
      setErros(err.erros);
    } else {
      setErro((err as Error).message);
    }
  };

  // Mesma validação automática da chave da venda: o documento não pode estar em uso.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setChaveValidada(false);
    setErroChave('');
    /* eslint-enable react-hooks/set-state-in-effect */

    if (!chaveCompleta) {
      return;
    }

    let ativo = true;

    const temporizador = setTimeout(async () => {
      setErros({});

      try {
        await vendasService.validarChave({
          numero,
          modelo,
          serie,
          codCliente: previa.codCliente,
        });

        if (ativo) {
          setChaveValidada(true);
        }
      } catch (err) {
        if (ativo) {
          if (err instanceof ApiError && err.erros) {
            setErros(err.erros);
          } else {
            setErroChave((err as Error).message);
          }
        }
      }
    }, 400);

    return () => {
      ativo = false;
      clearTimeout(temporizador);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelo, serie, numero]);

  const GerarParcelas = async () => {
    if (!(await campoCondicao.validar())) {
      return;
    }

    setErro('');
    setErros({});

    try {
      const gerado = await ordensServicoService.gerarParcelasFaturamento(previa.numOdS, {
        tipo,
        codCondDePag: campoCondicao.codigo,
        dtEmissao,
      });

      setPrazo({ juros: gerado.juros, totalAPrazo: gerado.totalAPrazo });
      setParcelas(
        gerado.parcelas.map((parcela) => ({
          numParcela: parcela.numParcela,
          codFormaDePag: String(parcela.codFormaDePag),
          valor: parcela.valor,
          dtVencimento: paraDataInput(parcela.dtVencimento),
        }))
      );
    } catch (err) {
      TratarErro(err);
    }
  };

  const Faturar = async () => {
    const validacoes = await Promise.all([
      campoCondicao.validar(),
      ehPecas ? campoTransportadora.validar() : Promise.resolve(true),
    ]);

    if (
      validacoes.includes(false) ||
      !window.confirm(
        ehPecas
          ? 'Faturar as peças? O estoque será baixado e a NF-e e as contas a receber serão geradas.'
          : 'Faturar os serviços? A NFS-e e as contas a receber serão geradas.'
      )
    ) {
      return;
    }

    setEnviando(true);
    setErro('');
    setErros({});

    try {
      await ordensServicoService.faturar(previa.numOdS, {
        tipo,
        numero,
        modelo,
        serie,
        codCondDePag: campoCondicao.codigo,
        dtEmissao,
        codTransp: ehPecas ? campoTransportadora.codigo || null : null,
        dtSaida: ehPecas ? dtSaida || null : null,
        fretePorConta: ehPecas ? fretePorConta : null,
        infoCompl: infoCompl.trim() || null,
        parcelas: parcelas.map((parcela) => ({
          numParcela: parcela.numParcela,
          codFormaDePag: Number(parcela.codFormaDePag),
          valor: paraDecimal(parcela.valor),
          dtVencimento: parcela.dtVencimento,
        })),
      });
      onConcluido();
    } catch (err) {
      TratarErro(err);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <FormModal
      titulo={`${TITULOS[tipo]} — OS ${previa.numOdS}`}
      erro={erro}
      onFechar={onFechar}
      onSubmit={(evento) => {
        evento.preventDefault();
        void Faturar();
      }}
    >
      <FormSecao>
        <FormCampo label="Modelo" obrigatorio colunas={1} htmlFor="modelo" erro={erros.modelo}>
          <input
            className="numerico"
            id="modelo"
            value={modelo}
            onChange={(evento) => setModelo(evento.target.value.replace(/\D/g, ''))}
            maxLength={2}
            disabled={!liberado}
            required
          />
        </FormCampo>
        <FormCampo label="Série" obrigatorio colunas={1} htmlFor="serie" erro={erros.serie}>
          <input
            className="numerico"
            id="serie"
            value={serie}
            onChange={(evento) => setSerie(evento.target.value.replace(/\D/g, ''))}
            maxLength={2}
            disabled={!liberado}
            required
          />
        </FormCampo>
        <FormCampo
          label="Número"
          obrigatorio
          colunas={2}
          htmlFor="numero"
          erro={erros.numero ?? (erroChave || undefined)}
        >
          <input
            className="numerico"
            id="numero"
            value={numero}
            onChange={(evento) => setNumero(evento.target.value.replace(/\D/g, ''))}
            maxLength={9}
            placeholder="9 dígitos"
            disabled={!liberado}
            required
            autoFocus
          />
        </FormCampo>
        <FormCampo label="Código do cliente" colunas={1.5}>
          <input className="numerico" value={previa.codCliente} disabled readOnly />
        </FormCampo>
        <FormCampo label="Nome do cliente" colunas={4.5}>
          <input value={previa.cliente ?? ''} disabled readOnly />
        </FormCampo>
      </FormSecao>

      <FormSecao>
        <FormCampo
          label="Emissão"
          obrigatorio
          colunas={2}
          htmlFor="dtEmissao"
          erro={erros.dtEmissao}
        >
          <input
            id="dtEmissao"
            type="date"
            value={dtEmissao}
            onChange={(evento) => setDtEmissao(evento.target.value)}
            max={hojeLocalParaDataInput()}
            disabled={!chaveValidada || !liberado}
            required
          />
        </FormCampo>
        {ehPecas && (
          <FormCampo label="Saída" colunas={2} htmlFor="dtSaida" erro={erros.dtSaida}>
            <input
              id="dtSaida"
              type="date"
              value={dtSaida}
              onChange={(evento) => setDtSaida(evento.target.value)}
              min={dtEmissao}
              max={hojeLocalParaDataInput()}
              disabled={!chaveValidada}
            />
          </FormCampo>
        )}
      </FormSecao>

      <div>
        <h4 style={{ marginBottom: '0.75rem', fontWeight: 600 }}>
          {ehPecas ? 'Peças substituídas (produtos vinculados)' : 'Serviços executados'}
        </h4>
        <TabelaWrapper style={{ height: 'auto', maxHeight: '260px' }}>
          <Tabela>
            <thead>
              <tr>
                <th className="numerico">Código</th>
                <th>{ehPecas ? 'Produto' : 'Serviço'}</th>
                <th className="numerico">Qtd.</th>
                <th className="numerico">Valor unitário (R$)</th>
                <th className="numerico">Total (R$)</th>
              </tr>
            </thead>
            <tbody>
              {ehPecas
                ? previa.pecas.itens.map((item) => (
                    <tr key={item.codProduto}>
                      <td className="numerico">{item.codProduto}</td>
                      <td>
                        <InfoBlock title={item.produto}>{item.produto}</InfoBlock>
                      </td>
                      <td className="numerico">{item.quantidade}</td>
                      <td className="numerico">{item.valorUnitario}</td>
                      <td className="numerico">
                        {(item.quantidade * Number(item.valorUnitario)).toFixed(2)}
                      </td>
                    </tr>
                  ))
                : previa.servicos.itens.map((item) => (
                    <tr key={item.codServico}>
                      <td className="numerico">{item.codServico}</td>
                      <td>
                        <InfoBlock title={item.servico}>{item.servico}</InfoBlock>
                      </td>
                      <td className="numerico">{item.quantidade}</td>
                      <td className="numerico">{item.valorUnitario}</td>
                      <td className="numerico">
                        {(item.quantidade * Number(item.valorUnitario)).toFixed(2)}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </Tabela>
        </TabelaWrapper>
      </div>

      <FormSecao>
        <FormCampo label={ehPecas ? 'Total das peças' : 'Total dos serviços'} colunas={2}>
          <input className="numerico" disabled readOnly value={grupo.total} />
        </FormCampo>
      </FormSecao>

      {ehPecas && (
        <FormSecao>
          <CampoConsulta
            campo={campoTransportadora}
            Consulta={TransportadoraConsulta}
            rotulo="Transportadora"
            rotuloCodigo="Código da transportadora"
            rotuloNome="Nome da transportadora"
            erroApi={erros.codTransp}
            colunas={[2, 1.5, 6]}
            desabilitado={!chaveValidada}
          />
          <FormCampo
            label="Frete por conta"
            obrigatorio
            colunas={2.3}
            htmlFor="fretePorConta"
            erro={erros.fretePorConta}
          >
            <select
              id="fretePorConta"
              value={fretePorConta}
              onChange={(evento) => setFretePorConta(evento.target.value)}
              disabled={!chaveValidada}
              required
            >
              <option value="">Selecione…</option>
              {FRETE_POR_CONTA.map((opcao) => (
                <option key={opcao} value={opcao}>
                  {opcao}
                </option>
              ))}
            </select>
          </FormCampo>
        </FormSecao>
      )}

      <FormSecao>
        <CampoConsulta
          campo={campoCondicao}
          Consulta={CondicaoPagamentoConsulta}
          rotulo="Condição de pagamento"
          rotuloCodigo="Código da condição"
          rotuloNome="Descrição da condição"
          obrigatorio
          erroApi={erros.codCondDePag}
          colunas={[2, 1, 5]}
          desabilitado={!chaveValidada || !liberado}
        />
      </FormSecao>

      <div>
        <h4 style={{ marginBottom: '0.75rem', fontWeight: 600 }}>Parcelas</h4>
        <GrupoBotoes style={{ marginBottom: '0.75rem' }}>
          {liberado ? (
            <Botao
              type="button"
              onClick={() => {
                void GerarParcelas();
              }}
              disabled={!chaveValidada || !campoCondicao.codigo}
            >
              Gerar parcelas
            </Botao>
          ) : (
            <Botao
              type="button"
              $variante="secundario"
              onClick={() => {
                setParcelas([]);
                setPrazo(null);
              }}
            >
              Descartar parcelas
            </Botao>
          )}
        </GrupoBotoes>
        {parcelas.length > 0 && (
          <CompraParcelas
            parcelas={parcelas}
            onAlterar={setParcelas}
            somenteLeitura={false}
            rotuloTotal={ehPecas ? 'Total das peças' : 'Total dos serviços'}
            totalCompra={grupo.total}
            juros={prazo?.juros ?? null}
            totalAPrazo={prazo?.totalAPrazo ?? null}
            erro={erros.parcelas}
          />
        )}
      </div>

      <FormSecao>
        <FormCampo
          label="Informações complementares"
          colunas={12}
          htmlFor="infoCompl"
          erro={erros.infoCompl}
        >
          <textarea
            id="infoCompl"
            value={infoCompl}
            onChange={(evento) => setInfoCompl(evento.target.value.toUpperCase())}
            disabled={!chaveValidada}
            maxLength={2000}
            rows={2}
          />
        </FormCampo>
      </FormSecao>

      <FormSecao>
        <FormCampo label="Status" colunas={2}>
          <CaixaSelecao value={true} onChange={() => undefined} desabilitado />
        </FormCampo>
      </FormSecao>

      <FormAcoes>
        <Botao type="button" $variante="secundario" onClick={onFechar}>
          Cancelar
        </Botao>
        <Botao
          type="submit"
          disabled={enviando || !chaveValidada || !parcelasFecham || (ehPecas && !fretePorConta)}
        >
          {enviando ? 'Faturando…' : 'Faturar'}
        </Botao>
      </FormAcoes>
    </FormModal>
  );
}
