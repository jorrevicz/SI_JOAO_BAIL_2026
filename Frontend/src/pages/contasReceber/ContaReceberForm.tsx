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

  const total = baixando ? previa?.vlrTotal : (inicial.valorBaixa ?? inicial.vlrTotal);

  return (
    <FormModal titulo={TITULOS[modo]} erro={erro} onFechar={onCancelar} onSubmit={submit}>
      <FormSecao>
        <Campo rotulo="Modelo" valor={inicial.modelo} colunas={1} />
        <Campo rotulo="Série" valor={inicial.serie} colunas={1} />
        <Campo rotulo="Número" valor={inicial.numero} colunas={2} />
        <Campo rotulo="Parcela" valor={inicial.parcela} colunas={1} />
        <Campo rotulo="Código do cliente" valor={inicial.codCliente} colunas={2} />
        <Campo rotulo="Cliente" valor={inicial.cliente} colunas={5} />
      </FormSecao>

      <FormSecao>
        <Campo rotulo="Código da forma" valor={inicial.codFormaDePag} colunas={2} />
        <Campo rotulo="Forma de pagamento" valor={inicial.formaDePag} colunas={5} />
      </FormSecao>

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
        <Campo rotulo="Valor da parcela" valor={inicial.valor} colunas={2} />
        <Campo rotulo="Juro" valor={inicial.juro} colunas={2} />
        <Campo rotulo="Desconto" valor={previa?.desconto ?? inicial.desconto} colunas={2} />
        <Campo rotulo="Multa" valor={previa?.multa ?? inicial.multa} colunas={2} />
        <Campo rotulo="Valor total" valor={total} colunas={2} />
      </FormSecao>

      {inicial.justificativaCancelamento && (
        <FormSecao>
          <Campo
            rotulo="Justificativa do cancelamento"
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
