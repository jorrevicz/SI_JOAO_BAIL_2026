import { useEffect, useRef, useState } from 'react';
import { CaixaSelecao } from '../../components/caixaSelecao';
import { ApiError } from '../../services/api';
import { vendasService, type CalculoVenda, type ItemVendaInput } from '../../services/vendas';
import { clientesService } from '../../services/clientes';
import { transportadorasService } from '../../services/transportadoras';
import { condicoesPagamentoService } from '../../services/condicoesPagamento';
import { FRETE_POR_CONTA } from '../../services/notasFiscais';
import { CampoConsulta } from '../../components/campoConsulta';
import { useCampoConsulta } from '../../hooks/campoConsulta';
import { ClienteConsulta } from '../clientes/ClienteConsulta';
import { TransportadoraConsulta } from '../transportadoras/TransportadoraConsulta';
import { CondicaoPagamentoConsulta } from '../condicoesPagamento-Parcela/CondicaoPagamentoConsulta';
import { CompraParcelas } from '../compras/CompraParcelas';
import { somaParcelasEmCentavos, type ParcelaLocal } from '../compras/parcelas';
import { hojeLocalParaDataInput, paraDataInput } from '../../utils/formatters';
import { VendaItemForm, type ItemVendaLocal } from './VendaItemForm';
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
  InfoBlock,
} from './style';

interface Props {
  onConcluido: () => void;
  onFechar: () => void;
}

const paraDecimal = (valor: string) => Number(valor || 0).toFixed(2);

const paraEntradaItem = (item: ItemVendaLocal): ItemVendaInput => ({
  codProduto: item.codProduto,
  quantidade: Number(item.quantidade),
  desconto: paraDecimal(item.desconto),
});

// Lançamento da venda: a chave (modelo, série, número e cliente) é informada e validada antes
// de liberar o restante, como na compra. Os cálculos são do Backend.
// Com as parcelas geradas, produtos, despesas, emissão e condição ficam bloqueados.
export default function VendaForm({ onConcluido, onFechar }: Props) {
  const [modelo, setModelo] = useState('55');
  const [serie, setSerie] = useState('01');
  const [numero, setNumero] = useState('');
  const [chaveValidada, setChaveValidada] = useState(false);
  const [erroChave, setErroChave] = useState('');
  const campoCliente = useCampoConsulta({
    codigoInicial: null,
    buscar: clientesService.obter,
    codigoDe: (cliente) => cliente.codCliente,
    descricaoDe: (cliente) => cliente.cliente,
  });
  const campoTransportadora = useCampoConsulta({
    codigoInicial: null,
    buscar: transportadorasService.obter,
    codigoDe: (transportadora) => transportadora.codTransp,
    descricaoDe: (transportadora) => transportadora.transportadora,
  });
  const campoCondicao = useCampoConsulta({
    codigoInicial: null,
    buscar: condicoesPagamentoService.obter,
    codigoDe: (condicao) => condicao.codCondDePag,
    descricaoDe: (condicao) => condicao.descricao ?? '',
  });
  const [dtEmissao, setDtEmissao] = useState(hojeLocalParaDataInput());
  const [dtSaida, setDtSaida] = useState(hojeLocalParaDataInput());
  const [frete, setFrete] = useState('');
  const [seguro, setSeguro] = useState('');
  const [despesas, setDespesas] = useState('');
  const [fretePorConta, setFretePorConta] = useState('');
  const [infoCompl, setInfoCompl] = useState('');
  const [itens, setItens] = useState<ItemVendaLocal[]>([]);
  const [parcelas, setParcelas] = useState<ParcelaLocal[]>([]);
  const [prazo, setPrazo] = useState<{ juros: string; totalAPrazo: string } | null>(null);
  const [ultimoCalculo, setCalculo] = useState<CalculoVenda | null>(null);
  const [erro, setErro] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  const calculo = itens.length > 0 ? ultimoCalculo : null;
  const liberado = parcelas.length === 0;
  const parcelasFecham =
    prazo !== null &&
    somaParcelasEmCentavos(parcelas) === Math.round(Number(prazo.totalAPrazo) * 100);

  const TratarErro = (err: unknown) => {
    if (err instanceof ApiError && err.erros) {
      setErros(err.erros);
    } else {
      setErro((err as Error).message);
    }
  };

  const chaveCompleta =
    modelo.length === 2 && serie.length === 2 && numero.length === 9 && campoCliente.codigo > 0;
  const chaveTravada = chaveValidada || itens.length > 0;

  // A validação dispara sozinha quando todos os campos da chave estão preenchidos.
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
        if (!(await campoCliente.validar())) {
          return;
        }

        await vendasService.validarChave({
          numero,
          modelo,
          serie,
          codCliente: campoCliente.codigo,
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
  }, [modelo, serie, numero, campoCliente.codigo]);

  // Como na compra (RN006, com o fornecedor): ao escolher o cliente, a condição de pagamento
  // cadastrada nele (obrigatória) é pré-preenchida; o usuário pode trocá-la só para esta venda.
  const clienteAplicado = useRef<number | undefined>(undefined);

  useEffect(() => {
    const cliente = campoCliente.entidade;

    if (!cliente || cliente.codCliente === clienteAplicado.current || !liberado) {
      return;
    }

    clienteAplicado.current = cliente.codCliente;
    condicoesPagamentoService
      .obter(cliente.codCondDePag)
      .then(campoCondicao.selecionar)
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campoCliente.entidade]);

  useEffect(() => {
    let ativo = true;

    if (itens.length === 0) {
      return;
    }

    const temporizador = setTimeout(() => {
      vendasService
        .calcular({
          frete: paraDecimal(frete),
          seguro: paraDecimal(seguro),
          despesas: paraDecimal(despesas),
          itens: itens.map(paraEntradaItem),
        })
        .then((resultado) => {
          if (ativo) {
            setCalculo(resultado);
            setErro('');
          }
        })
        .catch((err) => {
          if (ativo) {
            setCalculo(null);
            TratarErro(err);
          }
        });
    }, 300);

    return () => {
      ativo = false;
      clearTimeout(temporizador);
    };
  }, [itens, frete, seguro, despesas]);

  const dadosDoCalculo = () => ({
    frete: paraDecimal(frete),
    seguro: paraDecimal(seguro),
    despesas: paraDecimal(despesas),
    itens: itens.map(paraEntradaItem),
  });

  const GerarParcelas = async () => {
    if (!(await campoCondicao.validar())) {
      return;
    }

    setErro('');
    setErros({});

    try {
      const gerado = await vendasService.gerarParcelas({
        ...dadosDoCalculo(),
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

  const Lancar = async () => {
    const validacoes = await Promise.all([
      campoCliente.validar(),
      campoTransportadora.validar(),
      campoCondicao.validar(),
    ]);

    if (
      validacoes.includes(false) ||
      !window.confirm(
        'Lançar a venda? O estoque será baixado, a nota fiscal e as contas a receber serão geradas e a venda não poderá ser editada.'
      )
    ) {
      return;
    }

    setEnviando(true);
    setErro('');
    setErros({});

    try {
      await vendasService.criar({
        ...dadosDoCalculo(),
        numero,
        modelo,
        serie,
        codCliente: campoCliente.codigo,
        codTransp: campoTransportadora.codigo || null,
        codCondDePag: campoCondicao.codigo,
        dtEmissao,
        dtSaida: dtSaida || null,
        parcelas: parcelas.map((parcela) => ({
          numParcela: parcela.numParcela,
          codFormaDePag: Number(parcela.codFormaDePag),
          valor: paraDecimal(parcela.valor),
          dtVencimento: parcela.dtVencimento,
        })),
        fretePorConta,
        infoCompl: infoCompl.trim() || null,
      });
      onConcluido();
    } catch (err) {
      TratarErro(err);
    } finally {
      setEnviando(false);
    }
  };

  const camposDespesa = [
    { id: 'frete', rotulo: 'Frete', valor: frete, alterar: setFrete },
    { id: 'seguro', rotulo: 'Seguro', valor: seguro, alterar: setSeguro },
    { id: 'despesas', rotulo: 'Outras despesas', valor: despesas, alterar: setDespesas },
  ];

  return (
    <FormModal
      titulo="Nova venda"
      erro={erro}
      onFechar={onFechar}
      onSubmit={(evento) => {
        evento.preventDefault();
        void Lancar();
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
            disabled={chaveTravada}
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
            disabled={chaveTravada}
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
            disabled={chaveTravada}
            required
            autoFocus
          />
        </FormCampo>
        <CampoConsulta
          campo={campoCliente}
          Consulta={ClienteConsulta}
          rotulo="Cliente"
          rotuloCodigo="Código do cliente"
          rotuloNome="Nome do cliente"
          obrigatorio
          erroApi={erros.codCliente}
          colunas={[1.5, 1, 4.5]}
          desabilitado={chaveTravada}
        />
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
      </FormSecao>

      <div>
        <h4 style={{ marginBottom: '0.75rem', fontWeight: 600 }}>Produtos</h4>
        <VendaItemForm
          codigosNaLista={itens.map((item) => item.codProduto)}
          onAdicionar={(item) => setItens([...itens, item])}
          desabilitado={!chaveValidada || !liberado}
        />

        {itens.length > 0 && (
          <TabelaWrapper style={{ marginTop: '0.75rem', height: 'auto', maxHeight: '260px' }}>
            <Tabela>
              <thead>
                <tr>
                  <th className="numerico">Código</th>
                  <th>Produto</th>
                  <th>Un.</th>
                  <th className="numerico">Qtd.</th>
                  <th className="numerico">Preço (R$)</th>
                  <th className="numerico">Desconto (R$)</th>
                  <th className="numerico">Total (R$)</th>
                  <th className="numerico">Estoque após a venda</th>
                  {liberado && <th>Ações</th>}
                </tr>
              </thead>
              <tbody>
                {itens.map((item) => {
                  const calculado = calculo?.itens.find(
                    (outro) => outro.codProduto === item.codProduto
                  );

                  return (
                    <tr key={item.codProduto}>
                      <td className="numerico">{item.codProduto}</td>
                      <td>
                        <InfoBlock title={item.produto}>{item.produto}</InfoBlock>
                      </td>
                      <td>{item.unidade}</td>
                      <td className="numerico">{item.quantidade}</td>
                      <td className="numerico">{calculado?.valorUnitario ?? '—'}</td>
                      <td className="numerico">{paraDecimal(item.desconto)}</td>
                      <td className="numerico">{calculado?.valorLiquido ?? '—'}</td>
                      <td className="numerico">{calculado?.estoqueResultante ?? '—'}</td>
                      {liberado && (
                        <td>
                          <Botao
                            type="button"
                            $variante="perigo"
                            onClick={() =>
                              setItens(
                                itens.filter((outro) => outro.codProduto !== item.codProduto)
                              )
                            }
                          >
                            Remover
                          </Botao>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </Tabela>
          </TabelaWrapper>
        )}
        {erros.itens && <ErroCampo>{erros.itens}</ErroCampo>}
      </div>

      <FormSecao>
        {camposDespesa.map((campo) => (
          <FormCampo
            key={campo.id}
            label={campo.rotulo}
            colunas={1.5}
            htmlFor={campo.id}
            erro={erros[campo.id]}
          >
            <input
              id={campo.id}
              type="number"
              min="0"
              step="0.01"
              value={campo.valor}
              onChange={(evento) => campo.alterar(evento.target.value)}
              disabled={!chaveValidada || !liberado}
              placeholder="0.00"
            />
          </FormCampo>
        ))}
        <FormCampo label="Total da venda" colunas={1.5}>
          <input className="numerico" disabled readOnly value={calculo?.vlrTotal ?? '0.00'} />
        </FormCampo>
      </FormSecao>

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
              disabled={!chaveValidada || !calculo || !campoCondicao.codigo}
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
            rotuloTotal="Total da venda"
            totalCompra={calculo?.vlrTotal ?? null}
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
          disabled={
            enviando || !chaveValidada || !calculo || !parcelasFecham || fretePorConta === ''
          }
        >
          {enviando ? 'Lançando…' : 'Lançar venda'}
        </Botao>
      </FormAcoes>
    </FormModal>
  );
}
