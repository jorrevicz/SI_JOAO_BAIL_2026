import { useState } from 'react';
import { ApiError } from '../../services/api';
import { cargosService, type Cargo, type CreateCargoInput } from '../../services/cargos';
import { FormModal, FormSecao, FormCampo, FormAcoes, Botao } from './style';
import { CaixaSelecao } from '../../components/caixaSelecao';

interface Props {
  inicial: Partial<Cargo>;
  onSalvo: (salvo: Cargo) => void;
  onCancelar: () => void;
}

export default function CargoForm({ inicial, onSalvo, onCancelar }: Props) {
  const [form, setForm] = useState<CreateCargoInput>({
    cargo: inicial.cargo ?? '',
    isActive: inicial.isActive ?? true,
  });
  const [erro, setErro] = useState('');
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const editando = !!inicial.codCargo;

  const submit = async (evento: React.SyntheticEvent) => {
    evento.preventDefault();
    setSalvando(true);
    setErro('');
    setErrosCampo({});

    try {
      if (editando) {
        onSalvo(await cargosService.atualizar(inicial.codCargo!, form));
      } else {
        onSalvo(await cargosService.criar(form));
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
      titulo={editando ? 'Editar cargo' : 'Novo cargo'}
      erro={erro}
      onFechar={onCancelar}
      onSubmit={submit}
    >
      <FormSecao>
        <FormCampo label="Cargo" obrigatorio colunas={9} htmlFor="cargo" erro={errosCampo.cargo}>
          <input
            id="cargo"
            value={form.cargo}
            onChange={(evento) => setForm({ ...form, cargo: evento.target.value.toUpperCase() })}
            maxLength={15}
            placeholder="Ex.: Técnico"
            required
            autoFocus
          />
        </FormCampo>

        <FormCampo label="Status" colunas={3}>
          <CaixaSelecao
            value={form.isActive}
            onChange={(evento) => setForm({ ...form, isActive: evento })}
          />
        </FormCampo>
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
