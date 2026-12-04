import { useState } from 'react';
import { type OrcamentoPecaOdSInput } from '../../services/ordensServico';
import { pecasService } from '../../services/pecas';
import { PecaConsulta } from '../pecas/PecaConsulta';
import { CampoConsulta } from '../../components/campoConsulta';
import { useCampoConsulta } from '../../hooks/campoConsulta';
import { FormSecao, FormCampo, Botao } from './style';
import { validarDecimal } from '../../utils/validators';

// A aprovação (herdada de OrcamentoPecaOdSInput) nasce pendente e é marcada na tabela.
export interface OrcamentoPecaOdSLocal extends OrcamentoPecaOdSInput {
  _uid: string;
  nomePeca: string;
}

interface Props {
  onAdicionar: (item: OrcamentoPecaOdSLocal) => void;
}

export function OrcamentoPecaOdSForm({ onAdicionar }: Props) {
  const campoPeca = useCampoConsulta({
    codigoInicial: null,
    buscar: pecasService.obter,
    codigoDe: (peca) => peca.codPeca,
    descricaoDe: (peca) => peca.peca,
  });
  const [vlrPv, setVlrPv] = useState('');
  const [erroPeca, setErroPeca] = useState('');
  const [erroValor, setErroValor] = useState('');

  const HandleAdicionar = async () => {
    let valido = true;

    // Confere no banco o código digitado à mão antes de incluir a peça no orçamento
    const pecaEncontrada = await campoPeca.resolver();

    if (!campoPeca.codigo) {
      setErroPeca('Informe o código da peça.');
      valido = false;
    } else {
      setErroPeca('');
    }

    if (!vlrPv || !/^[0-9]+(\.[0-9]{1,2})?$/.test(vlrPv) || Number(vlrPv) <= 0) {
      setErroValor('Informe o valor de venda (ex.: 89.90).');
      valido = false;
    } else {
      setErroValor('');
    }

    if (!valido || !pecaEncontrada) {
      return;
    }

    onAdicionar({
      _uid: crypto.randomUUID(),
      codPeca: pecaEncontrada.codPeca,
      nomePeca: pecaEncontrada.peca,
      vlrPv: Number(vlrPv).toFixed(2),
      aprovado: false,
    });

    campoPeca.digitar('');
    setVlrPv('');
  };

  return (
    <FormSecao>
      <CampoConsulta
        campo={campoPeca}
        Consulta={PecaConsulta}
        rotulo="Peças"
        rotuloCodigo="Código da Peça"
        rotuloNome="Descrição"
        obrigatorio
        erroApi={erroPeca}
        colunas={[2, 2, 4]}
      />

      <FormCampo label="Valor PV" obrigatorio colunas={2} htmlFor="vlrPv" erro={erroValor}>
        <input
          className="numerico"
          id="vlrPv"
          value={vlrPv}
          onChange={(evento) => {
            setVlrPv(evento.target.value);
            setErroValor(validarDecimal(evento.target.value, 2, 'O valor de venda'));
          }}
          placeholder="89.90"
        />
      </FormCampo>

      <FormCampo colunas={2}>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Botao
            type="button"
            onClick={() => {
              void HandleAdicionar();
            }}
          >
            Adicionar
          </Botao>
        </div>
      </FormCampo>
    </FormSecao>
  );
}
