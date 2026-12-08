import { useEffect, useRef, useState } from 'react';
import { CaixaSelecao } from '../../components/caixaSelecao';
import { ApiError } from '../../services/api';
import {
  comprasService,
  type CompraDetalhe,
  type CompraId,
  type CalculoCompra,
  type ItemCompraInput,
  type ParcelaCompraInput,
  type CabecalhoCompraInput,
} from '../../services/compras';
import { fornecedoresService } from '../../services/fornecedores';
import { transportadorasService } from '../../services/transportadoras';
import { condicoesPagamentoService } from '../../services/condicoesPagamento';
import { FRETE_POR_CONTA } from '../../services/notasFiscais';
import { CampoConsulta } from '../../components/campoConsulta';
import { ConfirmarSenhaModal } from '../../components/confirmarSenha';
import { useCampoConsulta } from '../../hooks/campoConsulta';
import { FornecedorConsulta } from '../fornecedores/FornecedorConsulta';
import { TransportadoraConsulta } from '../transportadoras/TransportadoraConsulta';
import { CondicaoPagamentoConsulta } from '../condicoesPagamento-Parcela/CondicaoPagamentoConsulta';
import { hojeLocalParaDataInput, paraDataInput, formatarCusto } from '../../utils/formatters';
import {
  comErroDoCampo,
  validarDataChegadaCompra,
  validarDataEmissaoCompra,
  validarDecimal,
  validarDigitos,
} from '../../utils/validators';
import { CompraItemForm, type ItemLocal } from './CompraItemForm';
import { CompraParcelas } from './CompraParcelas';
import { somaParcelasEmCentavos, type ParcelaLocal } from './parcelas';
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
  Alerta,
  InfoBlock,
} from './style';

// novo: o botão "Lançar compra" faz o cadastro já lançado (a compra não tem rascunho nem
// edição — RN013) e gera a NF-e da compra. consulta/cancelar: sem uso desde que a compra
// passou a ser consultada e cancelada pela NF-e (`NotasEntrada`) — a consulta da compra
// pela chave foi desativada no Backend; os modos ficam aqui até a mudança se consolidar.
export type ModoCompra = 'novo' | 'consulta' | 'cancelar';

interface Props {
  compra: CompraDetalhe | null;
  modo: ModoCompra;
  onConcluido: () => void;
  onFechar: () => void;
}

const TITULOS: Record<ModoCompra, string> = {
  novo: 'Nova compra',
  consulta: 'Consultar compra',
  cancelar: 'Cancelar compra',
};

// Texto do input numérico → decimal com 2 casas exigido pela API (só formatação).
const paraDecimal = (valor: string) => Number(valor || 0).toFixed(2);

const paraEntradaItem = (item: ItemLocal): ItemCompraInput => ({
  codProduto: item.codProduto,
  quantidade: Number(item.quantidade),
  valorUnitario: paraDecimal(item.valorUnitario),
  desconto: paraDecimal(item.desconto),
  unidade: item.unidade,
});

const paraEntradaParcela = (parcela: ParcelaLocal): ParcelaCompraInput => ({
  numParcela: parcela.numParcela,
  codFormaDePag: Number(parcela.codFormaDePag),
  valor: paraDecimal(parcela.valor),
  dtVencimento: parcela.dtVencimento,
});

export default function CompraForm({ compra, modo, onConcluido, onFechar }: Props) {
  const somenteLeitura = modo !== 'novo';

  // O fornecedor também é parte da chave (CompraId), mas vive no campo de consulta abaixo.
  const [chave, setChave] = useState<Omit<CompraId, 'codForn'>>({
    numero: compra?.numero ?? '',
    modelo: compra?.modelo ?? '',
    serie: compra?.serie ?? '',
  });
  const [chaveValidada, setChaveValidada] = useState(modo !== 'novo');
  // Erro da validação da chave sem campo específico (ex.: 409 documento já cadastrado),
  // exibido no campo Número.
  const [erroChave, setErroChave] = useState('');

  const campoFornecedor = useCampoConsulta({
    codigoInicial: compra?.codForn,
    buscar: fornecedoresService.obter,
    codigoDe: (fornecedor) => fornecedor.codForn,
    descricaoDe: (fornecedor) => fornecedor.fornecedor,
  });
  const campoTransportadora = useCampoConsulta({
    codigoInicial: compra?.codTransp,
    buscar: transportadorasService.obter,
    codigoDe: (transportadora) => transportadora.codTransp,
    descricaoDe: (transportadora) => transportadora.transportadora,
  });
  const idCompra: CompraId = { ...chave, codForn: campoFornecedor.codigo };

  const campoCondicao = useCampoConsulta({
    codigoInicial: compra?.codCondDePag,
    buscar: condicoesPagamentoService.obter,
    codigoDe: (condicao) => condicao.codCondDePag,
    descricaoDe: (condicao) => condicao.descricao ?? '',
  });

  const [dtEmissao, setDtEmissao] = useState(
    compra ? paraDataInput(compra.dtEmissao) : hojeLocalParaDataInput()
  );
  const [dtChegada, setDtChegada] = useState(
    compra ? paraDataInput(compra.dtChegada) : hojeLocalParaDataInput()
  );
  const [frete, setFrete] = useState(compra?.frete ?? '');
  const [seguro, setSeguro] = useState(compra?.seguro ?? '');
  const [despesas, setDespesas] = useState(compra?.despesas ?? '');
  // Campos da NF-e gerada com o lançamento — informados aqui, gravados só na nota.
  const [fretePorConta, setFretePorConta] = useState('');
  const [infoCompl, setInfoCompl] = useState('');
  const [itens, setItens] = useState<ItemLocal[]>(
    (compra?.itens ?? []).map((item) => ({
      codProduto: item.codProduto,
      produto: item.produto,
      unidade: item.unidade,
      quantidade: String(item.quantidade),
      valorUnitario: item.valorUnitario,
      desconto: item.desconto,
    }))
  );

  // RN022/RN023 — parcelas da compra (geradas pela condição e ajustáveis só aqui)
  const [parcelas, setParcelas] = useState<ParcelaLocal[]>(
    (compra?.parcelas ?? []).map((parcela) => ({
      numParcela: parcela.numParcela,
      codFormaDePag: String(parcela.codFormaDePag),
      valor: parcela.valor,
      dtVencimento: paraDataInput(parcela.dtVencimento),
    }))
  );
  const [gerandoParcelas, setGerandoParcelas] = useState(false);
  // Juros e total a prazo calculados pelo Backend ao gerar as parcelas (RN022/RN023).
  const [prazo, setPrazo] = useState<{ juros: string; totalAPrazo: string } | null>(null);

  const [ultimoCalculo, setCalculo] = useState<CalculoCompra | null>(null);
  const [ultimosErrosCalculo, setErrosCalculo] = useState<Record<string, string>>({});
  const [justificativa, setJustificativa] = useState(compra?.justificativaCancelamento ?? '');
  const [confirmandoSenha, setConfirmandoSenha] = useState(false);
  const [erro, setErro] = useState('');
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [lancando, setLancando] = useState(false);

  // Sem itens não há o que calcular: a última prévia recebida deixa de valer.
  const calculo = itens.length > 0 ? ultimoCalculo : null;
  const errosCalculo = itens.length > 0 ? ultimosErrosCalculo : {};
  const camposLiberados = !somenteLeitura && chaveValidada;
  const erros = { ...errosCalculo, ...errosCampo };

  // RN019 — com o primeiro produto o documento fiscal (chave, fornecedor, transportadora,
  // datas e despesas) fica bloqueado; só volta a ser editável sem nenhum produto.
  // RN021 — com parcelas geradas, o documento e os produtos ficam bloqueados; voltar a
  // editá-los exige descartar as parcelas.
  const produtosLiberados = camposLiberados && parcelas.length === 0;
  // Com as parcelas geradas, tudo acima das datas (documento, produtos e condição) fica
  // bloqueado e só Emissão/Chegada voltam a ser preenchíveis (sem produtos também valem).
  const datasLiberadas = camposLiberados && (itens.length === 0 || parcelas.length > 0);
  // Produtos só podem ser consultados/adicionados com emissão e chegada preenchidas e válidas.
  const datasValidadas =
    chaveValidada &&
    dtEmissao !== '' &&
    dtChegada !== '' &&
    validarDataEmissaoCompra(dtEmissao) === '' &&
    validarDataChegadaCompra(dtChegada, dtEmissao) === '' &&
    !errosCampo.dtEmissao &&
    !errosCampo.dtChegada;
  const totalCompra = calculo?.vlrTotal ?? null;
  const totalAPrazo = prazo?.totalAPrazo ?? null;
  const parcelasFecham =
    totalAPrazo !== null &&
    somaParcelasEmCentavos(parcelas) === Math.round(Number(totalAPrazo) * 100);

  // RN006 — ao escolher o fornecedor, a condição de pagamento cadastrada nele é
  // pré-preenchida; o usuário pode trocá-la só para esta compra. Na edição, o fornecedor
  // já gravado não sobrescreve a condição escolhida antes.
  const fornecedorAplicado = useRef<number | undefined>(compra?.codForn);

  useEffect(() => {
    const fornecedor = campoFornecedor.entidade;

    if (!fornecedor || somenteLeitura || fornecedor.codForn === fornecedorAplicado.current) {
      return;
    }

    fornecedorAplicado.current = fornecedor.codForn;
    condicoesPagamentoService
      .obter(fornecedor.codCondDePag)
      .then(campoCondicao.selecionar)
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campoFornecedor.entidade]);

  // Prévia dos totais: todo o cálculo (rateio, custos, totais, saldo) é feito pelo Backend
  // a cada mudança de item ou despesa — o Frontend só exibe o resultado.
  useEffect(() => {
    let ativo = true;

    if (itens.length === 0) {
      return;
    }

    const temporizador = setTimeout(() => {
      comprasService
        .calcular({
          frete: paraDecimal(frete),
          seguro: paraDecimal(seguro),
          despesas: paraDecimal(despesas),
          itens: itens.map(paraEntradaItem),
        })
        .then((resultado) => {
          if (ativo) {
            setCalculo(resultado);
            setErrosCalculo({});
          }
        })
        .catch((err) => {
          if (ativo) {
            setCalculo(null);
            setErrosCalculo(
              err instanceof ApiError && err.erros ? err.erros : { itens: (err as Error).message }
            );
          }
        });
    }, 300);

    return () => {
      ativo = false;
      clearTimeout(temporizador);
    };
  }, [itens, frete, seguro, despesas]);

  // Tamanho exato de cada parte da chave — mesma regra do Backend (`documentoFiscalSchema`).
  const REGRAS_CHAVE: Record<keyof typeof chave, { tamanho: number; rotulo: string }> = {
    modelo: { tamanho: 2, rotulo: 'O modelo' },
    serie: { tamanho: 2, rotulo: 'A série' },
    numero: { tamanho: 9, rotulo: 'O número' },
  };

  const AlterarChave = (campo: keyof typeof chave, valor: string) => {
    const apenasDigitos = valor.replace(/\D/g, '');
    const regra = REGRAS_CHAVE[campo];

    setChave({ ...chave, [campo]: apenasDigitos });
    setErrosCampo((anterior) =>
      comErroDoCampo(anterior, campo, validarDigitos(apenasDigitos, [regra.tamanho], regra.rotulo))
    );
    setChaveValidada(false);
    setErroChave('');
  };

  // RN007 — número/modelo/série/fornecedor validados (formato e inexistência) antes de
  // liberar o resto. A validação dispara sozinha assim que todos os campos da chave estão
  // preenchidos; o fornecedor faz parte da chave, então precisa existir antes.
  const chaveCompleta =
    chave.numero.length === 9 &&
    chave.modelo.length === 2 &&
    chave.serie.length === 2 &&
    campoFornecedor.codigo > 0;

  useEffect(() => {
    if (modo !== 'novo') {
      return;
    }

    // Mudou a chave: a validação anterior deixa de valer.
    /* eslint-disable react-hooks/set-state-in-effect */
    setChaveValidada(false);
    setErroChave('');
    /* eslint-enable react-hooks/set-state-in-effect */

    if (!chaveCompleta) {
      return;
    }

    let ativo = true;

    const temporizador = setTimeout(async () => {
      setErrosCampo({});

      try {
        if (!(await campoFornecedor.validar())) {
          return;
        }

        await comprasService.validarChave(idCompra);

        if (ativo) {
          setChaveValidada(true);
        }
      } catch (err) {
        if (ativo) {
          if (err instanceof ApiError && err.erros) {
            setErrosCampo(err.erros);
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
  }, [chave.numero, chave.modelo, chave.serie, campoFornecedor.codigo]);

  // RN022 — o Backend calcula as parcelas (valor e vencimento) a partir da condição escolhida;
  // o Frontend só as exibe. Regerar substitui as linhas, inclusive os ajustes manuais.
  const GerarParcelas = async () => {
    if (!(await campoCondicao.validar())) {
      return;
    }

    if (
      parcelas.length > 0 &&
      !window.confirm(
        'Gerar as parcelas de novo descarta os ajustes feitos nas parcelas atuais. Continuar?'
      )
    ) {
      return;
    }

    setGerandoParcelas(true);
    setErro('');

    try {
      const gerado = await comprasService.gerarParcelas({
        codCondDePag: campoCondicao.codigo,
        dtEmissao,
        frete: paraDecimal(frete),
        seguro: paraDecimal(seguro),
        despesas: paraDecimal(despesas),
        itens: itens.map(paraEntradaItem),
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
    } finally {
      setGerandoParcelas(false);
    }
  };

  // RN021 — sair do modo de parcelas para voltar ao documento/produtos.
  const DescartarParcelas = () => {
    if (
      window.confirm(
        'Descartar as parcelas geradas para voltar a editar o documento e os produtos?'
      )
    ) {
      setParcelas([]);
      setPrazo(null);
    }
  };

  const TratarErro = (err: unknown) => {
    if (err instanceof ApiError && err.erros) {
      setErrosCampo(err.erros);
    } else {
      setErro((err as Error).message);
    }
  };

  // RN013/RN018 — lançar é o próprio cadastro: grava a compra e dá entrada no estoque e no
  // custo médio numa transação do Backend; depois disso a compra só pode ser cancelada.
  const Lancar = async () => {
    const validacoes = await Promise.all([
      campoFornecedor.validar(),
      campoTransportadora.validar(),
      campoCondicao.validar(),
    ]);

    const erroEmissao =
      dtEmissao === '' ? 'Informe a data de emissão.' : validarDataEmissaoCompra(dtEmissao);
    const erroChegada = validarDataChegadaCompra(dtChegada, dtEmissao);

    if (erroEmissao !== '' || erroChegada !== '') {
      setErrosCampo((anterior) =>
        comErroDoCampo(comErroDoCampo(anterior, 'dtEmissao', erroEmissao), 'dtChegada', erroChegada)
      );
      return;
    }

    if (validacoes.includes(false)) {
      return;
    }

    if (
      !window.confirm(
        'Lançar a compra? O estoque e o custo médio dos produtos serão atualizados, as contas a pagar e a nota fiscal serão geradas e a compra não poderá mais ser editada.'
      )
    ) {
      return;
    }

    const dados: CabecalhoCompraInput = {
      codTransp: campoTransportadora.codigo || null,
      codCondDePag: campoCondicao.codigo,
      dtEmissao,
      dtChegada,
      frete: paraDecimal(frete),
      seguro: paraDecimal(seguro),
      despesas: paraDecimal(despesas),
      itens: itens.map(paraEntradaItem),
      parcelas: parcelas.map(paraEntradaParcela),
      fretePorConta,
      infoCompl: infoCompl.trim() || null,
    };

    await comprasService.criar({ ...idCompra, ...dados });

    onConcluido();
  };

  const Executar = async (acao: () => Promise<void>) => {
    setLancando(true);
    setErro('');
    setErrosCampo({});

    try {
      await acao();
    } catch (err) {
      TratarErro(err);
    } finally {
      setLancando(false);
    }
  };

  const submit = (evento: React.SyntheticEvent) => {
    evento.preventDefault();

    if (modo === 'cancelar') {
      // RN014 — justificativa informada, falta o popup de login/confirmação.
      setConfirmandoSenha(true);
      return;
    }

    if (modo === 'novo') {
      void Executar(Lancar);
    }
  };

  const ConfirmarCancelamento = () => {
    setConfirmandoSenha(false);

    void Executar(async () => {
      await comprasService.cancelar(idCompra, { justificativaCancelamento: justificativa });
      onConcluido();
    });
  };

  const itemCalculado = (codProduto: number) =>
    calculo?.itens.find((item) => item.codProduto === codProduto);

  const avisoSituacao = compra?.justificativaCancelamento
    ? 'Compra cancelada.'
    : compra
      ? 'Compra lançada — estoque e custos já foram atualizados.'
      : '';

  return (
    <>
      <FormModal titulo={TITULOS[modo]} erro={erro} onFechar={onFechar} onSubmit={submit}>
        {avisoSituacao && somenteLeitura && <Alerta role="status">{avisoSituacao}</Alerta>}

        {/* Documento (RN007) */}
        <FormSecao>
          <FormCampo label="Modelo" obrigatorio colunas={1} htmlFor="modelo" erro={erros.modelo}>
            <input
              className="numerico"
              id="modelo"
              value={chave.modelo}
              onChange={(evento) => AlterarChave('modelo', evento.target.value)}
              maxLength={2}
              placeholder="2 dígitos"
              disabled={modo !== 'novo' || chaveValidada || itens.length > 0}
              required
            />
          </FormCampo>

          <FormCampo label="Série" obrigatorio colunas={1} htmlFor="serie" erro={erros.serie}>
            <input
              className="numerico"
              id="serie"
              value={chave.serie}
              onChange={(evento) => AlterarChave('serie', evento.target.value)}
              maxLength={2}
              placeholder="2 dígitos"
              disabled={modo !== 'novo' || chaveValidada || itens.length > 0}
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
              value={chave.numero}
              onChange={(evento) => AlterarChave('numero', evento.target.value)}
              maxLength={9}
              placeholder="9 dígitos"
              disabled={modo !== 'novo' || chaveValidada || itens.length > 0}
              required
              autoFocus={modo === 'novo'}
            />
          </FormCampo>
          <FormCampo colunas={0.5}>
            <div></div>
          </FormCampo>
          <CampoConsulta
            campo={campoFornecedor}
            rotulo="Fornecedor"
            rotuloCodigo="Código do fornecedor"
            rotuloNome="Nome do fornecedor"
            Consulta={FornecedorConsulta}
            obrigatorio
            erroApi={erros.codForn}
            colunas={[1.5, 1, 4.5]}
            desabilitado={modo !== 'novo' || chaveValidada || itens.length > 0}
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
              onChange={(evento) => {
                const valor = evento.target.value;

                setDtEmissao(valor);

                // A emissão é livre; a chegada é que se ajusta: se a nova emissão passar da
                // chegada atual, a chegada acompanha a emissão (desde que não seja futura).
                const chegadaAjustada =
                  valor !== '' &&
                  dtChegada !== '' &&
                  dtChegada < valor &&
                  valor <= hojeLocalParaDataInput()
                    ? valor
                    : dtChegada;

                setDtChegada(chegadaAjustada);
                setErrosCampo((anterior) =>
                  comErroDoCampo(
                    comErroDoCampo(
                      anterior,
                      'dtEmissao',
                      valor === '' ? 'Informe a data de emissão.' : validarDataEmissaoCompra(valor)
                    ),
                    'dtChegada',
                    validarDataChegadaCompra(chegadaAjustada, valor)
                  )
                );
              }}
              max={hojeLocalParaDataInput()}
              disabled={!datasLiberadas || itens.length > 0}
              required
            />
          </FormCampo>

          <FormCampo
            label="Chegada"
            obrigatorio
            colunas={2}
            htmlFor="dtChegada"
            erro={erros.dtChegada}
          >
            <input
              id="dtChegada"
              type="date"
              value={dtChegada}
              onChange={(evento) => {
                const valor = evento.target.value;

                setDtChegada(valor);
                setErrosCampo((anterior) =>
                  comErroDoCampo(
                    anterior,
                    'dtChegada',
                    valor === ''
                      ? 'Informe a data de chegada.'
                      : validarDataChegadaCompra(valor, dtEmissao)
                  )
                );
              }}
              min={dtEmissao}
              max={hojeLocalParaDataInput()}
              disabled={!datasLiberadas || itens.length > 0}
              required
            />
          </FormCampo>
        </FormSecao>

        <div>
          {produtosLiberados && !datasValidadas && (
            <span
              role="status"
              style={{
                display: 'block',
                marginBottom: '0.75rem',
                color: '#666',
                fontSize: '0.875rem',
              }}
            >
              Informe e valide as datas de emissão e chegada para consultar e adicionar produtos.
            </span>
          )}
        </div>

        {/* Produtos — rateio em % e R$ (RN011), totais por coluna e total dos produtos (RN012) */}
        <div>
          <h4 style={{ marginBottom: '0.75rem', fontWeight: 600 }}>Produtos</h4>

          {!somenteLeitura && (
            <CompraItemForm
              codigosNaLista={itens.map((item) => item.codProduto)}
              onAdicionar={(item) => setItens([...itens, item])}
              desabilitado={!produtosLiberados || !datasValidadas}
            />
          )}

          {itens.length > 0 && (
            <>
              <TabelaWrapper style={{ marginTop: '0.75rem', height: 'auto', maxHeight: '260px' }}>
                <Tabela>
                  <thead>
                    <tr>
                      <th className="numerico">Código</th>
                      <th>Produto</th>
                      <th>Un.</th>
                      <th className="numerico">Qtd.</th>
                      <th className="numerico">Valor unit. (R$)</th>
                      <th className="numerico">Desconto (R$)</th>
                      <th className="numerico">Total (R$)</th>
                      <th className="numerico">
                        Porcentagem <br />
                        de Rateio
                      </th>
                      <th className="numerico">
                        Valor <br />
                        de Rateio (R$)
                      </th>
                      <th className="numerico">Custo unit. (R$)</th>
                      {produtosLiberados && <th>Ações</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {itens.map((item) => {
                      const calculado = itemCalculado(item.codProduto);

                      return (
                        <tr key={item.codProduto}>
                          <td className="numerico">{item.codProduto}</td>
                          <td>
                            <InfoBlock title={item.produto}>{item.produto}</InfoBlock>
                          </td>
                          <td>{item.unidade}</td>
                          <td className="numerico">{item.quantidade}</td>
                          <td className="numerico">{paraDecimal(item.valorUnitario)}</td>
                          <td className="numerico">{paraDecimal(item.desconto)}</td>
                          <td className="numerico">{calculado?.valorLiquido ?? '—'}</td>
                          <td className="numerico">
                            {calculado ? `${calculado.percentualRateio}%` : '—'}
                          </td>
                          <td className="numerico">{calculado?.valorRateio ?? '—'}</td>
                          <td className="numerico">
                            {calculado ? formatarCusto(calculado.custoMedioProduto) : '—'}
                          </td>
                          {produtosLiberados && (
                            <td>
                              <GrupoBotoes>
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
                              </GrupoBotoes>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                  {calculo && (
                    <tfoot>
                      <tr>
                        <th colSpan={3}>Totais</th>
                        <th className="numerico">{calculo.totalQuantidade}</th>
                        <th className="numerico">{calculo.totalValorUnitario}</th>
                        <th className="numerico">{calculo.totalDescontos}</th>
                        <th className="numerico">{calculo.totalProdutos}</th>
                        {produtosLiberados && <th />}
                      </tr>
                    </tfoot>
                  )}
                </Tabela>
              </TabelaWrapper>

              <div style={{ marginTop: '0.5rem', textAlign: 'right', fontWeight: 600 }}>
                Total dos produtos: R$ {calculo?.totalProdutos ?? '0.00'}
              </div>
              {erros.itens && <ErroCampo>{erros.itens}</ErroCampo>}
            </>
          )}
        </div>

        {/* RN009/RN017 — as três despesas juntas, antes dos produtos (base do rateio) */}
        {itens.length != 0 && (
          <>
            <FormSecao>
              <FormCampo label="Frete" colunas={1.3} htmlFor="frete" erro={erros.frete}>
                <input
                  id="frete"
                  type="number"
                  min="0"
                  step="0.01"
                  value={frete}
                  onChange={(evento) => {
                    const valor = evento.target.value;

                    setFrete(valor);
                    setErrosCampo((anterior) =>
                      comErroDoCampo(anterior, 'frete', validarDecimal(valor, 2, 'O frete'))
                    );
                  }}
                  disabled={!produtosLiberados}
                  placeholder="0.00"
                />
              </FormCampo>

              <FormCampo label="Seguro" colunas={1.3} htmlFor="seguro" erro={erros.seguro}>
                <input
                  id="seguro"
                  type="number"
                  min="0"
                  step="0.01"
                  value={seguro}
                  onChange={(evento) => {
                    const valor = evento.target.value;

                    setSeguro(valor);
                    setErrosCampo((anterior) =>
                      comErroDoCampo(anterior, 'seguro', validarDecimal(valor, 2, 'O seguro'))
                    );
                  }}
                  disabled={!produtosLiberados}
                  placeholder="0.00"
                />
              </FormCampo>

              <FormCampo
                label="Outras despesas"
                colunas={1.3}
                htmlFor="despesas"
                erro={erros.despesas}
              >
                <input
                  id="despesas"
                  type="number"
                  min="0"
                  step="0.01"
                  value={despesas}
                  onChange={(evento) => {
                    const valor = evento.target.value;

                    setDespesas(valor);
                    setErrosCampo((anterior) =>
                      comErroDoCampo(
                        anterior,
                        'despesas',
                        validarDecimal(valor, 2, 'As outras despesas')
                      )
                    );
                  }}
                  disabled={!produtosLiberados}
                  placeholder="0.00"
                />
              </FormCampo>
              <FormCampo colunas={6}>
                <div></div>
              </FormCampo>
              <FormCampo label="Total da compra" colunas={1.3}>
                <input
                  className="numerico"
                  disabled
                  readOnly
                  value={calculo?.vlrTotal ?? '0.00'}
                  style={{ fontWeight: 700 }}
                />
              </FormCampo>
            </FormSecao>
          </>
        )}

        <FormSecao>
          <CampoConsulta
            campo={campoTransportadora}
            Consulta={TransportadoraConsulta}
            rotulo="Transportadora"
            rotuloCodigo="Código da transportadora"
            rotuloNome="Nome da transportadora"
            erroApi={erros.codTransp}
            colunas={[2, 1.5, 6]}
            desabilitado={!produtosLiberados || itens.length === 0}
          />

          {/* NF-e — modalidade do frete, gravada só na nota gerada com o lançamento */}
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
              disabled={!camposLiberados}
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

        {/* RN006 — condição herdada do fornecedor, alterável só para esta compra */}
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
            desabilitado={!calculo || itens.length === 0}
          />
        </FormSecao>

        {/* RN021/RN022/RN023 — parcelas da compra, geradas pela condição e ajustáveis só aqui */}
        <div>
          <h4 style={{ marginBottom: '0.75rem', fontWeight: 600 }}>Parcelas</h4>
          {camposLiberados && (
            <>
              <GrupoBotoes style={{ marginBottom: '0.75rem' }}>
                <Botao
                  type="button"
                  onClick={() => {
                    void GerarParcelas();
                  }}
                  disabled={
                    gerandoParcelas || itens.length === 0 || !calculo || !campoCondicao.codigo
                  }
                >
                  {gerandoParcelas
                    ? 'Gerando…'
                    : parcelas.length > 0
                      ? 'Gerar parcelas novamente'
                      : 'Gerar parcelas'}
                </Botao>
                {parcelas.length > 0 && (
                  <Botao type="button" $variante="secundario" onClick={DescartarParcelas}>
                    Descartar parcelas
                  </Botao>
                )}
              </GrupoBotoes>
            </>
          )}
          {parcelas.length > 0 && (
            <>
              <CompraParcelas
                parcelas={parcelas}
                onAlterar={setParcelas}
                somenteLeitura={somenteLeitura}
                totalCompra={totalCompra}
                juros={prazo?.juros ?? null}
                totalAPrazo={totalAPrazo}
                erro={erros.parcelas}
              />
            </>
          )}
        </div>

        {/* RN015 — saldo e preço de venda ao final */}
        {calculo && (
          <div>
            <h4 style={{ marginBottom: '0.75rem', fontWeight: 600 }}>Saldo e preço de venda</h4>
            <TabelaWrapper style={{ height: 'auto', maxHeight: '220px' }}>
              <Tabela>
                <thead>
                  <tr>
                    <th>Produto</th>
                    <th className="numerico">Estoque atual</th>
                    {modo === 'novo' && <th className="numerico">Saldo após o lançamento</th>}
                    {modo === 'novo' && (
                      <th className="numerico">Custo médio após o lançamento (R$)</th>
                    )}
                    <th className="numerico">Preço de venda (R$)</th>
                  </tr>
                </thead>
                <tbody>
                  {calculo.itens.map((item) => (
                    <tr key={item.codProduto}>
                      <td>
                        <InfoBlock title={item.produto}>{item.produto}</InfoBlock>
                      </td>
                      <td className="numerico">{item.estoqueAtual ?? '—'}</td>
                      {modo === 'novo' && <td className="numerico">{item.estoqueResultante}</td>}
                      {modo === 'novo' && (
                        <td className="numerico">{formatarCusto(item.custoMedioResultante)}</td>
                      )}
                      <td className="numerico">{item.precoVenda ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </Tabela>
            </TabelaWrapper>
          </div>
        )}

        {/* NF-e — bloco de notas (informações complementares), gravado só na nota */}
        {modo === 'novo' && (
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
                maxLength={2000}
                rows={2}
                disabled={!camposLiberados}
              />
            </FormCampo>
          </FormSecao>
        )}

        {/* RN014 — justificativa do cancelamento */}
        {(modo === 'cancelar' || compra?.justificativaCancelamento) && (
          <FormSecao>
            <FormCampo
              label="Justificativa do cancelamento"
              obrigatorio={modo === 'cancelar'}
              colunas={12}
              htmlFor="justificativaCancelamento"
              erro={erros.justificativaCancelamento}
            >
              <input
                id="justificativaCancelamento"
                value={justificativa}
                onChange={(evento) => setJustificativa(evento.target.value.toUpperCase())}
                maxLength={255}
                disabled={modo !== 'cancelar'}
                required={modo === 'cancelar'}
                autoFocus={modo === 'cancelar'}
              />
            </FormCampo>
          </FormSecao>
        )}

        <FormSecao>
          <FormCampo label="Status" colunas={2}>
            <CaixaSelecao
              value={compra?.isActive ?? true}
              onChange={() => undefined}
              desabilitado
            />
          </FormCampo>
        </FormSecao>

        <FormAcoes>
          <Botao type="button" $variante="secundario" onClick={onFechar}>
            {somenteLeitura ? 'Voltar' : 'Cancelar'}
          </Botao>
          {modo === 'novo' && (
            <Botao
              type="submit"
              disabled={
                lancando ||
                !chaveValidada ||
                itens.length === 0 ||
                !parcelasFecham ||
                fretePorConta === ''
              }
            >
              {lancando ? 'Lançando…' : 'Lançar compra'}
            </Botao>
          )}
          {modo === 'cancelar' && (
            <Botao type="submit" $variante="perigo" disabled={lancando}>
              {lancando ? 'Cancelando…' : 'Confirmar cancelamento'}
            </Botao>
          )}
        </FormAcoes>
      </FormModal>

      {confirmandoSenha && (
        <ConfirmarSenhaModal
          titulo="Confirme sua identidade para cancelar a compra"
          onConfirmar={ConfirmarCancelamento}
          onCancelar={() => setConfirmandoSenha(false)}
        />
      )}
    </>
  );
}
