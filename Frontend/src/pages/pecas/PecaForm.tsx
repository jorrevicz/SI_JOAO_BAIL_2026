import { useState } from 'react';
import { ApiError } from '../../services/api';
import { pecasService, type Peca, type CreatePecaInput } from '../../services/pecas';
import { FormModal, FormSecao, FormCampo, FormAcoes, Botao } from './style';
import { CaixaSelecao } from '../../components/caixaSelecao';

interface Props {
  inicial: Partial<Peca>;
  onSalvo: (salvo: Peca) => void;
  onCancelar: () => void;
}

export default function PecaForm({ inicial, onSalvo, onCancelar }: Props) {
  const [form, setForm] = useState<CreatePecaInput>({
    peca: inicial.peca ?? '',
    isActive: inicial.isActive ?? true,
  });
  const [erro, setErro] = useState('');
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const editando = !!inicial.codPeca;

  const submit = async (evento: React.SyntheticEvent) => {
    evento.preventDefault();
    setSalvando(true);
    setErro('');
    setErrosCampo({});

    try {
      if (editando) {
        onSalvo(await pecasService.atualizar(inicial.codPeca!, form));
      } else {
        onSalvo(await pecasService.criar(form));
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
      titulo={editando ? 'Editar peça' : 'Nova peça'}
      erro={erro}
      onFechar={onCancelar}
      onSubmit={submit}
    >
      <FormSecao>
        <FormCampo label="Peça" obrigatorio colunas={9} htmlFor="peca" erro={errosCampo.peca}>
          <input
            id="peca"
            value={form.peca}
            onChange={(evento) => setForm({ ...form, peca: evento.target.value.toUpperCase() })}
            maxLength={20}
            placeholder="Ex.: Fonte ATX 500W"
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
