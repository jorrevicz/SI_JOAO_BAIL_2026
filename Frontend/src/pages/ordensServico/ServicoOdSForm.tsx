import { useState } from 'react';
import { type ServicoOdSInput } from '../../services/ordensServico';
import { funcionariosService } from '../../services/funcionarios';
import { servicosService } from '../../services/servicos';
import { ServicoConsulta } from '../servicos/ServicoConsulta';
import { cargosService } from '../../services/cargos';
import { TecnicoConsulta, NomeCargoNormalizado } from '../funcionarios/TecnicoConsulta';
import { CampoConsulta } from '../../components/campoConsulta';
import { useCampoConsulta } from '../../hooks/campoConsulta';
import { FormSecao, FormCampo, Botao } from './style';

export interface ServicoOdSLocal extends ServicoOdSInput {
  _uid: string;
  nomeServico: string;
  valorUnitario: string;
  codFuncionario: number;
  nomeFuncionario: string;
}

interface Props {
  onAdicionar: (item: ServicoOdSLocal) => void;
}

export function ServicoOdSForm({ onAdicionar }: Props) {
  const campoServico = useCampoConsulta({
    codigoInicial: null,
    buscar: servicosService.obter,
    codigoDe: (servico) => servico.codServico,
    descricaoDe: (servico) => servico.servico,
  });
  const campoTecnico = useCampoConsulta({
    codigoInicial: null,
    // Digitado à mão, o código precisa ser de um funcionário com cargo Técnico, como na consulta
    buscar: async (codigo) => {
      const funcionario = await funcionariosService.obter(codigo);
      const cargo = await cargosService.obter(funcionario.codCargo);

      if (NomeCargoNormalizado(cargo.cargo) !== 'tecnico') {
        throw new Error(`O funcionário ${codigo} não é um Técnico.`);
      }

      return funcionario;
    },
    codigoDe: (funcionario) => funcionario.codFuncionario,
    descricaoDe: (funcionario) => funcionario.funcionario,
  });
  const [qtdServico, setQtdServico] = useState(1);
  const [erroServico, setErroServico] = useState('');
  const [erroQuantidade, setErroQuantidade] = useState('');
  const [erroFuncionario, setErroFuncionario] = useState('');

  const HandleAdicionar = async () => {
    let valido = true;

    // Confere no banco os códigos digitados à mão antes de incluir o serviço na lista
    const [servicoEncontrado, tecnicoEncontrado] = await Promise.all([
      campoServico.resolver(),
      campoTecnico.resolver(),
    ]);

    if (!campoServico.codigo) {
      setErroServico('Informe o código do serviço.');
      valido = false;
    } else {
      setErroServico('');
    }

    if (!qtdServico || qtdServico <= 0) {
      setErroQuantidade('A quantidade deve ser maior que zero.');
      valido = false;
    } else {
      setErroQuantidade('');
    }

    if (!campoTecnico.codigo) {
      setErroFuncionario('Informe o código do técnico.');
      valido = false;
    } else {
      setErroFuncionario('');

      if (!tecnicoEncontrado) {
        valido = false;
      }
    }

    if (!valido || !servicoEncontrado || !tecnicoEncontrado) {
      return;
    }

    onAdicionar({
      _uid: crypto.randomUUID(),
      codServico: servicoEncontrado.codServico,
      nomeServico: servicoEncontrado.servico,
      valorUnitario: Number(servicoEncontrado.valor).toFixed(2),
      codFuncionario: tecnicoEncontrado.codFuncionario,
      nomeFuncionario: tecnicoEncontrado.funcionario,
      qtdServico,
    });

    campoServico.digitar('');
    campoTecnico.digitar('');
    setQtdServico(1);
  };

  return (
    <>
      <FormSecao>
        <CampoConsulta
          campo={campoServico}
          Consulta={ServicoConsulta}
          rotulo="Serviços"
          rotuloCodigo="Código do Serviço"
          rotuloNome="Descrição"
          obrigatorio
          erroApi={erroServico}
          colunas={[2, 1, 3]}
        />

        <FormCampo
          label="Quantidade"
          obrigatorio
          colunas={1.5}
          htmlFor="qtdServico"
          erro={erroQuantidade}
        >
          <input
            id="qtdServico"
            type="number"
            min={1}
            step={1}
            value={qtdServico}
            onChange={(evento) => setQtdServico(Number(evento.target.value))}
          />
        </FormCampo>

        <FormCampo label="Valor Unitário" colunas={2}>
          <input
            className="numerico"
            disabled
            readOnly
            value={campoServico.entidade ? Number(campoServico.entidade.valor).toFixed(2) : ''}
          />
        </FormCampo>
      </FormSecao>

      <FormSecao>
        <CampoConsulta
          campo={campoTecnico}
          Consulta={TecnicoConsulta}
          rotulo="Técnico"
          rotuloCodigo="Código do Técnico"
          rotuloNome="Nome do Técnico"
          obrigatorio
          erroApi={erroFuncionario}
          colunas={[4, 1, 4]}
        />

        <FormCampo colunas={3}>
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
    </>
  );
}
