import { useState } from 'react';
import { ApiError } from '../../services/api';
import { servicosService, type Servico, type CreateServicoInput } from '../../services/servicos';
import { FormModal, FormSecao, FormCampo, FormAcoes, Botao } from './style';
import { CaixaSelecao } from '../../components/caixaSelecao';
import { comErroDoCampo, validarDecimal } from '../../utils/validators';

interface Props {
  inicial: Partial<Servico>;
  onSalvo: (salvo: Servico) => void;
  onCancelar: () => void;
}

// O serviço do catálogo tem só descrição e valor; o técnico responsável é escolhido a cada
// execução da OS (ServicoOdSForm).
export default function ServicoForm({ inicial, onSalvo, onCancelar }: Props) {
  const [form, setForm] = useState<CreateServicoInput>({
    servico: inicial.servico ?? '',
    valor: inicial.valor ?? '',
    isActive: inicial.isActive ?? true,
  });

  const [erro, setErro] = useState('');
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const editando = !!inicial.codServico;

  const submit = async (evento: React.SyntheticEvent) => {
    evento.preventDefault();
    setSalvando(true);
    setErro('');
    setErrosCampo({});

    try {
      if (editando) {
        onSalvo(await servicosService.atualizar(inicial.codServico!, form));
      } else {
        onSalvo(await servicosService.criar(form));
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
      titulo={editando ? 'Editar serviço' : 'Novo serviço'}
      erro={erro}
      onFechar={onCancelar}
      onSubmit={submit}
    >
      <FormSecao>
        <FormCampo
          label="Serviço"
          obrigatorio
          colunas={6}
          htmlFor="servico"
          erro={errosCampo.servico}
        >
          <input
            id="servico"
            value={form.servico}
            onChange={(evento) => setForm({ ...form, servico: evento.target.value.toUpperCase() })}
            maxLength={80}
            placeholder="Ex.: Formatação"
            required
            autoFocus
          />
        </FormCampo>

        <FormCampo label="Valor" obrigatorio colunas={3} htmlFor="valor" erro={errosCampo.valor}>
          <input
            className="numerico"
            id="valor"
            value={form.valor}
            onChange={(evento) => {
              setForm({ ...form, valor: evento.target.value });
              setErrosCampo((anterior) =>
                comErroDoCampo(anterior, 'valor', validarDecimal(evento.target.value, 2, 'O valor'))
              );
            }}
            placeholder="150.00"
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
