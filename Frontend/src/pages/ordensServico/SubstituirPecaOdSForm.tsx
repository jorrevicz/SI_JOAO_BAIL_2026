import { useMemo, useState } from 'react';
import { type SubstituirPecaOdSInput } from '../../services/ordensServico';
import { pecasService, type Peca } from '../../services/pecas';
import { PecaConsulta } from '../pecas/PecaConsulta';
import { CampoConsulta } from '../../components/campoConsulta';
import { useCampoConsulta } from '../../hooks/campoConsulta';
import { FormSecao, FormCampo, Botao } from './style';

export interface SubstituirPecaOdSLocal extends SubstituirPecaOdSInput {
  _uid: string;
  nomePeca: string;
}

interface Props {
  // Só peças com orçamento aprovado nesta OS podem ser substituídas (o Backend confere de novo).
  codigosPecasAprovadas: Set<number>;
  onAdicionar: (item: SubstituirPecaOdSLocal) => void;
}

export function SubstituirPecaOdSForm({ codigosPecasAprovadas, onAdicionar }: Props) {
  // A consulta lista só as peças aprovadas no orçamento desta OS (uma peça retirada do
  // orçamento no diagnóstico deixa de aparecer).
  const PecaAprovadaConsulta = useMemo(
    () =>
      function PecaAprovadaConsulta(props: {
        onSelecionar: (aPeca: Peca) => void;
        onCancelar: () => void;
      }) {
        return <PecaConsulta {...props} codigosPermitidos={codigosPecasAprovadas} />;
      },
    [codigosPecasAprovadas]
  );
  const campoPeca = useCampoConsulta({
    codigoInicial: null,
    buscar: pecasService.obter,
    codigoDe: (peca) => peca.codPeca,
    descricaoDe: (peca) => peca.peca,
  });
  const [qtdPeca, setQtdPeca] = useState(1);
  const [vlrUnitarioPeca, setVlrUnitarioPeca] = useState('');
  const [erroPeca, setErroPeca] = useState('');
  const [erroQuantidade, setErroQuantidade] = useState('');
  const [erroValor, setErroValor] = useState('');

  const HandleAdicionar = async () => {
    let valido = true;

    // Confere no banco o código digitado à mão e se a peça tem orçamento aprovado nesta OS
    const pecaEncontrada = await campoPeca.resolver();

    if (!campoPeca.codigo) {
      setErroPeca('Informe o código da peça.');
      valido = false;
    } else if (pecaEncontrada && !codigosPecasAprovadas.has(pecaEncontrada.codPeca)) {
      setErroPeca('Esta peça não tem orçamento aprovado nesta OS.');
      valido = false;
    } else {
      setErroPeca('');
    }

    if (!qtdPeca || qtdPeca <= 0) {
      setErroQuantidade('A quantidade deve ser maior que zero.');
      valido = false;
    } else {
      setErroQuantidade('');
    }

    if (
      !vlrUnitarioPeca ||
      !/^[0-9]+(\.[0-9]{1,2})?$/.test(vlrUnitarioPeca) ||
      Number(vlrUnitarioPeca) <= 0
    ) {
      setErroValor('Informe o valor unitário (ex.: 89.90).');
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
      qtdPeca,
      vlrUnitarioPeca: Number(vlrUnitarioPeca),
    });

    campoPeca.digitar('');
    setQtdPeca(1);
    setVlrUnitarioPeca('');
  };

  return (
    <FormSecao>
      <CampoConsulta
        campo={campoPeca}
        Consulta={PecaAprovadaConsulta}
        rotulo="Peças"
        rotuloCodigo="Código da Peça"
        rotuloNome="Descrição"
        obrigatorio
        erroApi={erroPeca}
        colunas={[1.5, 1, 4]}
      />

      <FormCampo
        label="Quantidade"
        obrigatorio
        colunas={1.5}
        htmlFor="qtdPecaSubstituida"
        erro={erroQuantidade}
      >
        <input
          id="qtdPecaSubstituida"
          type="number"
          min={1}
          step={1}
          value={qtdPeca}
          onChange={(evento) => setQtdPeca(Number(evento.target.value))}
        />
      </FormCampo>

      <FormCampo
        label="Valor Unitário"
        obrigatorio
        colunas={2}
        htmlFor="vlrUnitarioPeca"
        erro={erroValor}
      >
        <input
          className="numerico"
          id="vlrUnitarioPeca"
          value={vlrUnitarioPeca}
          onChange={(evento) => setVlrUnitarioPeca(evento.target.value)}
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
