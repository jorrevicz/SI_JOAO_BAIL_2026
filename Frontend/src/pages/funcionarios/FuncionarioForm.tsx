import { useState } from 'react';
import { ApiError } from '../../services/api';
import {
  funcionariosService,
  type Funcionario,
  type CreateFuncionarioInput,
} from '../../services/funcionarios';
import { cidadesService } from '../../services/cidades';
import { cargosService } from '../../services/cargos';
import { FormModal, FormSecao, FormCampo, FormAcoes, Botao } from './style';
import { CaixaSelecao } from '../../components/caixaSelecao';
import { CampoConsulta } from '../../components/campoConsulta';
import { useCampoConsulta } from '../../hooks/campoConsulta';
import { CidadeConsulta } from '../cidades/CidadeConsulta';
import { CargoConsulta } from '../cargos/CargoConsulta';
import { comErroDoCampo, validarTelefone } from '../../utils/validators';

interface Props {
  inicial: Partial<Funcionario>;
  onSalvo: (salvo: Funcionario) => void;
  onCancelar: () => void;
}

export default function FuncionarioForm({ inicial, onSalvo, onCancelar }: Props) {
  const [form, setForm] = useState({
    funcionario: inicial.funcionario ?? '',
    funcFone: inicial.funcFone ?? '',
    isActive: inicial.isActive ?? true,
  });

  const campoCidade = useCampoConsulta({
    codigoInicial: inicial.codCidade,
    buscar: cidadesService.obter,
    codigoDe: (entidade) => entidade.codCidade,
    descricaoDe: (entidade) => entidade.cidade,
  });

  const campoCargo = useCampoConsulta({
    codigoInicial: inicial.codCargo,
    buscar: cargosService.obter,
    codigoDe: (entidade) => entidade.codCargo,
    descricaoDe: (entidade) => entidade.cargo,
  });

  const [erro, setErro] = useState('');
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const editando = !!inicial.codFuncionario;

  const submit = async (evento: React.SyntheticEvent) => {
    evento.preventDefault();
    setSalvando(true);
    setErro('');
    setErrosCampo({});

    const validacoes = await Promise.all([campoCidade.validar(), campoCargo.validar()]);

    if (validacoes.includes(false)) {
      setSalvando(false);
      return;
    }

    const dados: CreateFuncionarioInput = {
      codCidade: campoCidade.codigo,
      codCargo: campoCargo.codigo,
      funcionario: form.funcionario,
      funcFone: form.funcFone,
      isActive: form.isActive,
    };

    try {
      if (editando) {
        onSalvo(await funcionariosService.atualizar(inicial.codFuncionario!, dados));
      } else {
        onSalvo(await funcionariosService.criar(dados));
      }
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
    <FormModal
      titulo={editando ? 'Editar funcionário' : 'Novo funcionário'}
      erro={erro}
      onFechar={onCancelar}
      onSubmit={submit}
    >
      <FormSecao>
        <FormCampo
          label="Nome do funcionário"
          obrigatorio
          colunas={6}
          htmlFor="funcionario"
          erro={errosCampo.funcionario}
        >
          <input
            id="funcionario"
            value={form.funcionario}
            onChange={(evento) =>
              setForm({ ...form, funcionario: evento.target.value.toUpperCase() })
            }
            maxLength={128}
            required
            autoFocus
          />
        </FormCampo>

        <FormCampo
          label="Telefone"
          obrigatorio
          colunas={3}
          htmlFor="funcFone"
          erro={errosCampo.funcFone}
        >
          <input
            id="funcFone"
            type="text"
            inputMode="numeric"
            value={form.funcFone}
            onChange={(evento) => {
              setForm({ ...form, funcFone: evento.target.value.replace(/\D/g, '') });
              setErrosCampo((anterior) =>
                comErroDoCampo(anterior, 'funcFone', validarTelefone(evento.target.value))
              );
            }}
            maxLength={15}
            placeholder="5511988887777"
            required
          />
        </FormCampo>

        <FormCampo label="Status" colunas={3}>
          <CaixaSelecao
            value={form.isActive}
            onChange={(evento) => setForm({ ...form, isActive: evento })}
          />
        </FormCampo>
      </FormSecao>

      <FormSecao>
        <CampoConsulta
          campo={campoCargo}
          Consulta={CargoConsulta}
          rotulo="Cargos"
          rotuloCodigo="Código do cargo"
          rotuloNome="Cargo"
          obrigatorio
          erroApi={errosCampo.codCargo}
          colunas={[2, 1, 4]}
        />
      </FormSecao>

      <FormSecao>
        <CampoConsulta
          campo={campoCidade}
          Consulta={CidadeConsulta}
          rotulo="Cidades"
          rotuloCodigo="Código da cidade"
          rotuloNome="Nome da cidade"
          obrigatorio
          erroApi={errosCampo.codCidade}
          colunas={[2, 1, 4]}
        />
      </FormSecao>

      <FormAcoes>
        <Botao type="button" $variante="secundario" onClick={onCancelar}>
          Cancelar
        </Botao>
        <Botao type="submit" disabled={salvando}>
          {salvando ? 'Salvando…' : 'Salvar'}
        </Botao>
      </FormAcoes>
    </FormModal>
  );
}
