import { useEffect, useState } from 'react';
import { ApiError } from '../../services/api';
import {
  contasPagamentoService,
  type ContaAPagar,
  type CreateContaAPagarInput,
  type PreviaBaixa,
} from '../../services/contasPagamento';
import { fornecedoresService } from '../../services/fornecedores';
import { formasPagamentoService } from '../../services/formasPagamento';
import { FormModal, FormSecao, FormCampo, FormAcoes, Botao } from './style';
import { CaixaSelecao } from '../../components/caixaSelecao';
import { FornecedorConsulta } from '../fornecedores/FornecedorConsulta';
import { FormaPagamentoConsulta } from '../formasPagamento/FormaPagamentoConsulta';
import { CampoConsulta } from '../../components/campoConsulta';
import { useCampoConsulta } from '../../hooks/campoConsulta';
import { hojeLocalParaDataInput, paraDataInput } from '../../utils/formatters';
import { comErroDoCampo, validarDecimal, validarDigitos } from '../../utils/validators';

// Novo: o botão "Lançar conta" cadastra a conta já baixada (sem edição, baixa posterior nem
// exclusão). consulta: só leitura. Não há cancelamento/exclusão por esta tela: a conta a
// pagar só é desativada pelo cancelamento da compra do mesmo documento (tela de Compras).
export type ModoConta = 'consulta' | 'baixar';

const TITULOS: Record<ModoConta, string> = {
  consulta: 'Consultar conta a pagar',
  baixar: 'Registrar baixa da conta a pagar',
};

// Texto do campo "Diferença na baixa": multa (atraso) soma, desconto (antecipação) abate.
function DescreverDiferenca(multa: string, desconto: string, situacao?: PreviaBaixa['situacao']) {
  if (Number(multa) > 0) {
    return `+${multa} (multa por atraso)`;
  }

  if (Number(desconto) > 0) {
    return `-${desconto} (desconto por pagamento antecipado)`;
  }

  if (situacao === 'atrasada' || situacao === 'antecipada') {
    return '0.00 (condição sem multa/desconto)';
  }

  return '0.00';
}

interface Props {
  modo?: ModoConta;
  inicial: Partial<ContaAPagar>;
  onSalvo: () => void;
  onCancelar: () => void;
}

export default function ContaPagamentoForm({ modo, inicial, onSalvo, onCancelar }: Props) {
  const [form, setForm] = useState<CreateContaAPagarInput>({
    numero: inicial.numero ?? '',
    modelo: inicial.modelo ?? '',
    serie: inicial.serie ?? '',
    parcela: inicial.parcela ?? 0,
    codFornecedor: inicial.codFornecedor ?? 0,
    codFormaDePag: inicial.codFormaDePag ?? 0,
    // Datas sem horário; ao criar, o vencimento nasce com a data de hoje (local).
    dtVencimento: inicial.dtVencimento
      ? paraDataInput(inicial.dtVencimento)
      : hojeLocalParaDataInput(),
    valor: inicial.valor ?? '',
    juro: inicial.juro ?? '0.00',
    desconto: inicial.desconto ?? '0.00',
    multa: inicial.multa ?? '0.00',
    // Em baixa, preenche com data atual se vazio; em consulta, exibe a data existente ou vazio.
    dtBaixa: inicial.dtBaixa
      ? paraDataInput(inicial.dtBaixa)
      : modo === 'baixar'
        ? hojeLocalParaDataInput()
        : '',
    isActive: inicial.isActive ?? true,
  });

  const campoFornecedor = useCampoConsulta({
    codigoInicial: inicial.codFornecedor,
    buscar: fornecedoresService.obter,
    codigoDe: (entidade) => entidade.codForn,
    descricaoDe: (entidade) => entidade.fornecedor,
  });

  const campoFormaPag = useCampoConsulta({
    codigoInicial: inicial.codFormaDePag,
    buscar: formasPagamentoService.obter,
    codigoDe: (entidade) => entidade.codFormaDePag,
    descricaoDe: (entidade) => entidade.formaDePag,
  });

  const [erro, setErro] = useState('');
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  // Valor total sem a diferença da baixa (valor + juro, sem multa nem desconto): calculado
  // pelo Backend a cada mudança. O total com a diferença aparece em "Diferença na baixa".
  const [vlrSemDiferenca, setVlrSemDiferenca] = useState('');

  useEffect(() => {
    let ativo = true;

    const temporizador = setTimeout(() => {
      const paraDecimal = (valor: string) => Number(valor || 0).toFixed(2);

      contasPagamentoService
        .calcularTotal({
          valor: paraDecimal(form.valor),
          juro: paraDecimal(form.juro),
          multa: '0.00',
          desconto: '0.00',
        })
        .then((resultado) => {
          if (ativo) {
            setVlrSemDiferenca(resultado.vlrTotal);
          }
        })
        .catch(() => undefined);
    }, 300);

    return () => {
      ativo = false;
      clearTimeout(temporizador);
    };
  }, [form.valor, form.juro]);

  // Baixa: multa/desconto, valor total e diferença vêm da prévia do Backend a cada mudança
  // da data da baixa (percentuais da condição de pagamento da compra).
  const [previa, setPrevia] = useState<PreviaBaixa | null>(null);

  // A baixa registra um pagamento já feito: a data não pode ser posterior a hoje. O `max` do
  // campo bloqueia o calendário; a mensagem cobre a data digitada à mão.
  const hoje = hojeLocalParaDataInput();
  const dtBaixaFutura = modo !== 'consulta' && form.dtBaixa! > hoje;
  const erroDtBaixa = dtBaixaFutura ? 'A data da baixa não pode ser futura.' : errosCampo.dtBaixa;

  useEffect(() => {
    if (modo !== 'baixar' || !form.dtBaixa || dtBaixaFutura) {
      return;
    }

    let ativo = true;

    contasPagamentoService
      .previaBaixa(
        {
          numero: form.numero,
          modelo: form.modelo,
          serie: form.serie,
          codFornecedor: form.codFornecedor,
          parcela: form.parcela,
        },
        form.dtBaixa
      )
      .then((resultado) => {
        if (ativo) {
          setPrevia(resultado);
          setErrosCampo((anterior) => comErroDoCampo(anterior, 'dtBaixa', ''));
        }
      })
      .catch((err) => {
        if (!ativo) {
          return;
        }

        setPrevia(null);

        if (err instanceof ApiError && err.erros) {
          setErrosCampo((anterior) => ({ ...anterior, ...err.erros }));
        } else {
          setErro((err as Error).message);
        }
      });

    return () => {
      ativo = false;
    };
  }, [
    modo,
    form.dtBaixa,
    dtBaixaFutura,
    form.numero,
    form.modelo,
    form.serie,
    form.codFornecedor,
    form.parcela,
  ]);

  // Sem data da baixa a prévia anterior deixa de valer.
  const previaAtual = modo === 'baixar' && form.dtBaixa && !dtBaixaFutura ? previa : null;

  const multaExibida = previaAtual?.multa ?? form.multa;
  const descontoExibido = previaAtual?.desconto ?? form.desconto;
  const totalComDiferenca =
    modo === 'baixar' ? (previaAtual?.vlrTotal ?? '') : (inicial.valorBaixa ?? '');
  const exibirDiferenca = modo === 'baixar' || !!inicial.dtBaixa;
  const diferencaExibida =
    modo === 'baixar'
      ? previaAtual
        ? DescreverDiferenca(previaAtual.multa, previaAtual.desconto, previaAtual.situacao)
        : ''
      : DescreverDiferenca(form.multa, form.desconto);

  const editando = !!(
    inicial.numero &&
    inicial.modelo &&
    inicial.serie &&
    inicial.codFornecedor &&
    inicial.parcela
  );

  // Sem edição: fora do modo novo (consulta ou baixa) tudo fica bloqueado para edição.
  // Uma conta cancelada (pela compra) mostra a justificativa só para leitura.
  const contaCancelada = !!inicial.justificativaCancelamento;
  const edicaoBloqueada = modo !== undefined;

  // A chave (numero/modelo/serie/fornecedor/parcela) precisa ser validada — formato e
  // inexistência prévia — antes de liberar a edição dos demais campos (ver docs/02-arquitetura.md).
  const [chaveValidada, setChaveValidada] = useState(editando);
  const [validandoChave, setValidandoChave] = useState(false);
  const [erroChave, setErroChave] = useState('');

  const AlterarChave = (campo: 'numero' | 'modelo' | 'serie', valor: string) => {
    setForm({ ...form, [campo]: valor });
  };

  // A validação dispara sozinha quando todos os campos da chave estão preenchidos.
  const chaveCompleta =
    form.numero.length === 9 &&
    form.modelo.length === 2 &&
    form.serie.length === 2 &&
    campoFornecedor.codigo > 0 &&
    form.parcela >= 1;

  useEffect(() => {
    if (editando) {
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
      setValidandoChave(true);
      setErrosCampo({});

      try {
        // O fornecedor faz parte da chave: precisa existir antes de validar o documento.
        if (!(await campoFornecedor.validar())) {
          return;
        }

        await contasPagamentoService.validarChave({
          numero: form.numero,
          modelo: form.modelo,
          serie: form.serie,
          codFornecedor: campoFornecedor.codigo,
          parcela: form.parcela,
        });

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
      } finally {
        if (ativo) {
          setValidandoChave(false);
        }
      }
    }, 400);

    return () => {
      ativo = false;
      clearTimeout(temporizador);
      setValidandoChave(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.numero, form.modelo, form.serie, form.parcela, campoFornecedor.codigo]);

  const submit = async (evento: React.SyntheticEvent) => {
    evento.preventDefault();

    if (modo === 'consulta' || dtBaixaFutura) {
      return;
    }

    setSalvando(true);
    setErro('');
    setErrosCampo({});

    if (modo === 'baixar') {
      setSalvando(true);
      try {
        const dtBaixaFinal = form.dtBaixa || hojeLocalParaDataInput();

        await contasPagamentoService.baixar(
          {
            numero: form.numero,
            modelo: form.modelo,
            serie: form.serie,
            codFornecedor: campoFornecedor.codigo,
            parcela: form.parcela,
          },
          dtBaixaFinal
        );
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
      return;
    }

    const validacoes = await Promise.all([campoFornecedor.validar(), campoFormaPag.validar()]);

    if (validacoes.includes(false)) {
      setSalvando(false);
      return;
    }

    const dados: CreateContaAPagarInput = {
      numero: form.numero,
      modelo: form.modelo,
      serie: form.serie,
      parcela: form.parcela,
      codFornecedor: campoFornecedor.codigo,
      codFormaDePag: campoFormaPag.codigo,
      dtVencimento: form.dtVencimento,
      valor: Number(form.valor).toFixed(2),
      juro: Number(form.juro).toFixed(2),
      desconto: Number(form.desconto).toFixed(2),
      multa: Number(form.multa).toFixed(2),
      dtBaixa: form.dtBaixa || undefined,
      isActive: form.isActive,
    };

    try {
      await contasPagamentoService.criar(dados);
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
    <>
      <FormModal
        titulo={modo ? TITULOS[modo] : 'Nova conta a pagar'}
        erro={erro}
        onFechar={onCancelar}
        onSubmit={submit}
      >
        <FormSecao>
          <FormCampo
            label="Modelo"
            obrigatorio
            colunas={1}
            htmlFor="modelo"
            erro={errosCampo.modelo}
          >
            <input
              className="numerico"
              id="modelo"
              value={form.modelo}
              onChange={(evento) => {
                AlterarChave('modelo', evento.target.value.replace(/\D/g, ''));
                setErrosCampo((anterior) =>
                  comErroDoCampo(
                    anterior,
                    'modelo',
                    validarDigitos(evento.target.value, [2], 'O modelo')
                  )
                );
              }}
              maxLength={2}
              placeholder="2 dígitos"
              disabled={editando}
              readOnly={editando}
              required
            />
          </FormCampo>

          <FormCampo label="Série" obrigatorio colunas={1} htmlFor="serie" erro={errosCampo.serie}>
            <input
              className="numerico"
              id="serie"
              value={form.serie}
              onChange={(evento) => {
                AlterarChave('serie', evento.target.value.replace(/\D/g, ''));
                setErrosCampo((anterior) =>
                  comErroDoCampo(
                    anterior,
                    'serie',
                    validarDigitos(evento.target.value, [2], 'A série')
                  )
                );
              }}
              maxLength={2}
              placeholder="2 dígitos"
              disabled={editando}
              readOnly={editando}
              required
            />
          </FormCampo>

          <FormCampo
            label="Número"
            obrigatorio
            colunas={2}
            htmlFor="numero"
            erro={errosCampo.numero}
          >
            <input
              className="numerico"
              id="numero"
              value={form.numero}
              onChange={(evento) => {
                AlterarChave('numero', evento.target.value.replace(/\D/g, ''));
                setErrosCampo((anterior) =>
                  comErroDoCampo(
                    anterior,
                    'numero',
                    validarDigitos(evento.target.value, [9], 'O número')
                  )
                );
              }}
              maxLength={9}
              placeholder="9 dígitos"
              disabled={editando}
              readOnly={editando}
              required
              autoFocus
            />
          </FormCampo>

          <FormCampo
            label="Parcela"
            obrigatorio
            colunas={1}
            htmlFor="parcela"
            erro={errosCampo.parcela}
          >
            <input
              id="parcela"
              type="number"
              min="1"
              value={form.parcela}
              onChange={(evento) => setForm({ ...form, parcela: Number(evento.target.value) })}
              disabled={editando}
              readOnly={editando}
              required
            />
          </FormCampo>
          <FormCampo colunas={0.5}>
            <div></div>
          </FormCampo>
          <CampoConsulta
            campo={campoFornecedor}
            Consulta={FornecedorConsulta}
            rotulo="Fornecedor"
            rotuloCodigo="Código do fornecedor"
            rotuloNome="Nome do fornecedor"
            obrigatorio
            erroApi={errosCampo.codFornecedor}
            colunas={[2, 1, 3.5]}
            desabilitado={editando}
          />
        </FormSecao>

        <FormSecao>
          {!editando && (
            <FormCampo label="Chave do documento" colunas={12} erro={erroChave}>
              <span role="status">
                {validandoChave
                  ? 'Validando…'
                  : chaveValidada
                    ? 'Chave válida ✓'
                    : 'Preencha a chave para validar'}
              </span>
            </FormCampo>
          )}
        </FormSecao>

        <FormSecao>
          <FormCampo label="Data da baixa" colunas={2} htmlFor="dtBaixa" erro={erroDtBaixa}>
            <input
              id="dtBaixa"
              type="date"
              value={form.dtBaixa}
              max={hoje}
              onChange={(evento) => setForm({ ...form, dtBaixa: evento.target.value })}
              disabled={modo === 'consulta' || (!editando && !chaveValidada)}
            />
          </FormCampo>

          <FormCampo
            label="Data de vencimento"
            obrigatorio
            colunas={2}
            htmlFor="dtVencimento"
            erro={errosCampo.dtVencimento}
          >
            <input
              id="dtVencimento"
              type="date"
              value={form.dtVencimento}
              onChange={(evento) => setForm({ ...form, dtVencimento: evento.target.value })}
              required
              disabled={(!editando && !chaveValidada) || edicaoBloqueada}
            />
          </FormCampo>
        </FormSecao>

        <FormSecao>
          <CampoConsulta
            campo={campoFormaPag}
            Consulta={FormaPagamentoConsulta}
            rotulo="Forma de pagamento"
            rotuloCodigo="Código da forma"
            rotuloNome="Descrição da forma"
            obrigatorio
            erroApi={errosCampo.codFormaDePag}
            colunas={[2, 1, 5]}
            desabilitado={(!editando && !chaveValidada) || edicaoBloqueada}
          />
        </FormSecao>

        <FormSecao>
          <FormCampo
            label="Valor da parcela"
            obrigatorio
            colunas={2}
            htmlFor="valor"
            erro={errosCampo.valor}
          >
            <input
              id="valor"
              type="number"
              step="0.01"
              min="0"
              value={form.valor}
              onChange={(evento) => {
                setForm({ ...form, valor: evento.target.value });
                setErrosCampo((anterior) =>
                  comErroDoCampo(
                    anterior,
                    'valor',
                    validarDecimal(evento.target.value, 2, 'O valor')
                  )
                );
              }}
              placeholder="0.00"
              required
              disabled={(!editando && !chaveValidada) || edicaoBloqueada}
            />
          </FormCampo>
        </FormSecao>

        <FormSecao>
          <FormCampo label="Juro" colunas={2} htmlFor="juro" erro={errosCampo.juro}>
            <input
              id="juro"
              type="number"
              step="0.01"
              min="0"
              value={form.juro}
              onChange={(evento) => {
                setForm({ ...form, juro: evento.target.value });
                setErrosCampo((anterior) =>
                  comErroDoCampo(anterior, 'juro', validarDecimal(evento.target.value, 2, 'O juro'))
                );
              }}
              placeholder="0.00"
              disabled={(!editando && !chaveValidada) || edicaoBloqueada}
            />
          </FormCampo>
        </FormSecao>

        <FormSecao>
          <FormCampo label="Desconto" colunas={2} htmlFor="desconto" erro={errosCampo.desconto}>
            <input
              id="desconto"
              type="number"
              step="0.01"
              min="0"
              value={descontoExibido}
              onChange={(evento) => {
                setForm({ ...form, desconto: evento.target.value });
                setErrosCampo((anterior) =>
                  comErroDoCampo(
                    anterior,
                    'desconto',
                    validarDecimal(evento.target.value, 2, 'O desconto')
                  )
                );
              }}
              placeholder="0.00"
              disabled={(!editando && !chaveValidada) || edicaoBloqueada}
            />
          </FormCampo>
        </FormSecao>

        <FormSecao>
          <FormCampo label="Multa" colunas={2} htmlFor="multa" erro={errosCampo.multa}>
            <input
              id="multa"
              type="number"
              step="0.01"
              min="0"
              value={multaExibida}
              onChange={(evento) => {
                setForm({ ...form, multa: evento.target.value });
                setErrosCampo((anterior) =>
                  comErroDoCampo(
                    anterior,
                    'multa',
                    validarDecimal(evento.target.value, 2, 'A multa')
                  )
                );
              }}
              placeholder="0.00"
              disabled={(!editando && !chaveValidada) || edicaoBloqueada}
            />
          </FormCampo>
        </FormSecao>

        <FormSecao>
          <FormCampo label="Valor total da baixa" colunas={2} htmlFor="valorBaixa">
            <input
              id="valorBaixa"
              type="number"
              step="0.01"
              min="0"
              // Calculado pelo Backend: valor + juro, desconsiderando multa e desconto.
              value={vlrSemDiferenca}
              placeholder="0.00"
              disabled={(!editando && !chaveValidada) || edicaoBloqueada}
              readOnly
              style={{ fontWeight: 700 }}
            />
          </FormCampo>
        </FormSecao>

        {exibirDiferenca && (
          <FormSecao>
            <FormCampo label="Diferença na baixa" colunas={2} htmlFor="diferencaBaixa">
              <input
                id="diferencaBaixa"
                // Total já com a diferença aplicada (calculado pelo Backend).
                className="numerico"
                value={totalComDiferenca}
                disabled
                readOnly
              />
            </FormCampo>

            {/* Diferença sobre o valor da parcela: multa por atraso ou desconto por antecipação. */}
            <FormCampo colunas={6}>
              <span role="status">{diferencaExibida}</span>
            </FormCampo>
          </FormSecao>
        )}

        <FormSecao>
          <FormCampo label="Status" colunas={3}>
            <CaixaSelecao
              value={form.isActive}
              onChange={(evento) => setForm({ ...form, isActive: evento })}
              desabilitado={edicaoBloqueada}
            />
          </FormCampo>
        </FormSecao>

        {contaCancelada && (
          <FormSecao>
            <FormCampo
              label="Justificativa do cancelamento (da compra)"
              colunas={12}
              htmlFor="justificativaCancelamento"
            >
              <input
                id="justificativaCancelamento"
                value={inicial.justificativaCancelamento ?? ''}
                disabled
                readOnly
              />
            </FormCampo>
          </FormSecao>
        )}

        <FormAcoes>
          <Botao type="button" $variante="secundario" onClick={onCancelar}>
            {modo === 'consulta' ? 'Voltar' : 'Cancelar'}
          </Botao>
          {modo === 'baixar' && (
            <Botao type="submit" disabled={salvando}>
              {salvando ? 'Registrando baixa…' : 'Confirmar registro da baixa'}
            </Botao>
          )}
          {!modo && (
            <Botao
              type="submit"
              disabled={salvando || (!editando && !chaveValidada) || edicaoBloqueada}
            >
              {salvando ? 'Lançando…' : 'Lançar conta'}
            </Botao>
          )}
        </FormAcoes>
      </FormModal>
    </>
  );
}
