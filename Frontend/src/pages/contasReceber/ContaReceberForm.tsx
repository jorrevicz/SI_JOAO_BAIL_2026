import { useEffect, useState } from 'react';
import { ApiError } from '../../services/api';
import {
  contasReceberService,
  type ContaAReceber,
  type ContaAReceberListagem,
  type PreviaBaixa,
} from '../../services/contasReceber';
import { FormModal, FormSecao, FormCampo, FormAcoes, Botao } from './style';
import { hojeLocalParaDataInput, paraDataInput } from '../../utils/formatters';
import { CaixaSelecao } from '../../components/caixaSelecao';

// A conta a receber é gerada e cancelada só pela origem: aqui só se consulta ou registra a baixa.
export type ModoConta = 'consulta' | 'baixar';

const TITULOS: Record<ModoConta, string> = {
  consulta: 'Consultar conta a receber',
  baixar: 'Registrar baixa da conta a receber',
};

interface Props {
  modo?: ModoConta;
  inicial: Partial<ContaAReceber> & Partial<ContaAReceberListagem>;
  onSalvo: () => void;
  onCancelar: () => void;
}

// Mesmo texto de Contas a Pagar: multa por atraso, desconto por antecipação ou nenhum.
function DescreverDiferenca(multa: string, desconto: string, situacao?: PreviaBaixa['situacao']) {
  if (Number(multa) > 0) {
    return `+${multa} (multa por atraso)`;
  }

  if (Number(desconto) > 0) {
    return `-${desconto} (desconto por recebimento antecipado)`;
  }

  if (situacao === 'atrasada' || situacao === 'antecipada') {
    return '0.00 (condição sem multa/desconto)';
  }

  return '0.00';
}

function Campo({
  rotulo,
  valor,
  colunas,
}: {
  rotulo: string;
  valor: string | number | null | undefined;
  colunas: number;
}) {
  return (
    <FormCampo label={rotulo} colunas={colunas}>
      <input value={valor ?? ''} aria-label={rotulo} disabled readOnly />
    </FormCampo>
  );
}

export default function ContaReceberForm({
  modo = 'consulta',
  inicial,
  onSalvo,
  onCancelar,
}: Props) {
  const hoje = hojeLocalParaDataInput();
  const baixando = modo === 'baixar';

  const [dtBaixa, setDtBaixa] = useState(
    inicial.dtBaixa ? paraDataInput(inicial.dtBaixa) : baixando ? hoje : ''
  );
  const [previa, setPrevia] = useState<PreviaBaixa | null>(null);
  const [erro, setErro] = useState('');
  const [erroDtBaixa, setErroDtBaixa] = useState('');
  const [salvando, setSalvando] = useState(false);

  const id = {
    numero: inicial.numero!,
    modelo: inicial.modelo!,
    serie: inicial.serie!,
    codCliente: inicial.codCliente!,
    parcela: inicial.parcela!,
  };

  const TratarErro = (err: unknown) => {
    if (err instanceof ApiError && err.erros) {
      setErroDtBaixa(err.erros.dtBaixa ?? '');
    } else {
      setErro((err as Error).message);
    }
  };

  // Valor total e diferença da baixa vêm da prévia do Backend a cada mudança da data.
  useEffect(() => {
    if (!baixando || !dtBaixa) {
      return;
    }

    let ativo = true;

    contasReceberService
      .previaBaixa(id, dtBaixa)
      .then((resultado) => {
        if (ativo) {
          setPrevia(resultado);
          setErroDtBaixa('');
        }
      })
      .catch((err) => {
        if (ativo) {
          setPrevia(null);
          TratarErro(err);
        }
      });

    return () => {
      ativo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baixando, dtBaixa]);

  const submit = async (evento: React.SyntheticEvent) => {
    evento.preventDefault();

    if (!baixando) {
      return;
    }

    setSalvando(true);
    setErro('');

    try {
      await contasReceberService.baixar(id, dtBaixa);
      onSalvo();
    } catch (err) {
      TratarErro(err);
    } finally {
      setSalvando(false);
    }
  };

  // Valor total sem a diferença da baixa (valor + juro), calculado pelo Backend — como em
  // Contas a Pagar; o total com multa/desconto aparece em "Diferença na baixa".
  const [vlrSemDiferenca, setVlrSemDiferenca] = useState('');

  useEffect(() => {
    let ativo = true;

    contasReceberService
      .calcularTotal({
        valor: Number(inicial.valor || 0).toFixed(2),
        juro: Number(inicial.juro || 0).toFixed(2),
        multa: '0.00',
        desconto: '0.00',
      })
      .then((resultado) => {
        if (ativo) {
          setVlrSemDiferenca(resultado.vlrTotal);
        }
      })
      .catch(() => undefined);

    return () => {
      ativo = false;
    };
  }, [inicial.valor, inicial.juro]);

  const previaAtual = baixando && dtBaixa ? previa : null;
  const totalComDiferenca = baixando ? (previaAtual?.vlrTotal ?? '') : (inicial.valorBaixa ?? '');
  const exibirDiferenca = baixando || !!inicial.dtBaixa;
  const diferencaExibida = baixando
    ? previaAtual
      ? DescreverDiferenca(previaAtual.multa, previaAtual.desconto, previaAtual.situacao)
      : ''
    : DescreverDiferenca(inicial.multa ?? '0', inicial.desconto ?? '0');

  return (
    <FormModal titulo={TITULOS[modo]} erro={erro} onFechar={onCancelar} onSubmit={submit}>
      <FormSecao>
        <Campo rotulo="Modelo" valor={inicial.modelo} colunas={1} />
        <Campo rotulo="Série" valor={inicial.serie} colunas={1} />
        <Campo rotulo="Número" valor={inicial.numero} colunas={2} />
        <Campo rotulo="Parcela" valor={inicial.parcela} colunas={1} />
        <FormCampo colunas={0.5}>
          <div></div>
        </FormCampo>
        <Campo rotulo="Código do cliente" valor={inicial.codCliente} colunas={1} />
        <Campo rotulo="Nome do cliente" valor={inicial.cliente} colunas={5.5} />
      </FormSecao>

      {/* Conta gerada pelo faturamento de uma OS (peças ou serviços). */}
      {inicial.numOdS != null && (
        <FormSecao>
          <Campo rotulo="Ordem de serviço" valor={inicial.numOdS} colunas={2} />
        </FormSecao>
      )}

      <FormSecao>
        <FormCampo label="Data da baixa" colunas={2} htmlFor="dtBaixa" erro={erroDtBaixa}>
          <input
            id="dtBaixa"
            type="date"
            value={dtBaixa}
            max={hoje}
            onChange={(evento) => setDtBaixa(evento.target.value)}
            disabled={!baixando}
            required={baixando}
          />
        </FormCampo>
        <Campo
          rotulo="Data de vencimento"
          valor={inicial.dtVencimento ? paraDataInput(inicial.dtVencimento) : ''}
          colunas={2}
        />
      </FormSecao>

      <FormSecao>
        <Campo rotulo="Código da forma" valor={inicial.codFormaDePag} colunas={1} />
        <Campo rotulo="Descrição da forma" valor={inicial.formaDePag} colunas={5} />
      </FormSecao>

      <FormSecao>
        <Campo rotulo="Valor da parcela" valor={inicial.valor} colunas={2} />
      </FormSecao>

      <FormSecao>
        <Campo rotulo="Juro" valor={inicial.juro} colunas={2} />
      </FormSecao>

      <FormSecao>
        <Campo rotulo="Desconto" valor={previaAtual?.desconto ?? inicial.desconto} colunas={2} />
      </FormSecao>

      <FormSecao>
        <Campo rotulo="Multa" valor={previaAtual?.multa ?? inicial.multa} colunas={2} />
      </FormSecao>

      <FormSecao>
        <FormCampo label="Valor total da baixa" colunas={2} htmlFor="valorBaixa">
          <input
            id="valorBaixa"
            className="numerico"
            value={vlrSemDiferenca}
            disabled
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
          <CaixaSelecao value={inicial.isActive ?? true} onChange={() => undefined} desabilitado />
        </FormCampo>
      </FormSecao>

      {inicial.justificativaCancelamento && (
        <FormSecao>
          <Campo
            rotulo="Justificativa do cancelamento (da venda)"
            valor={inicial.justificativaCancelamento}
            colunas={12}
          />
        </FormSecao>
      )}

      <FormAcoes>
        <Botao type="button" $variante="secundario" onClick={onCancelar}>
          {baixando ? 'Cancelar' : 'Voltar'}
        </Botao>
        {baixando && (
          <Botao type="submit" disabled={salvando}>
            {salvando ? 'Registrando baixa…' : 'Confirmar registro da baixa'}
          </Botao>
        )}
      </FormAcoes>
    </FormModal>
  );
}
