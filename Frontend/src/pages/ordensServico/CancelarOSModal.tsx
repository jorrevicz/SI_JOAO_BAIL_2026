import { useState } from 'react';
import { ApiError } from '../../services/api';
import { ordensServicoService, type OrdemServico } from '../../services/ordensServico';
import { ConfirmarSenhaModal } from '../../components/confirmarSenha';
import { FormModal, FormSecao, FormCampo, FormAcoes, Botao } from './style';

interface Props {
  os: OrdemServico;
  onSalvo: () => void;
  onCancelar: () => void;
}

// Cancelamento da OS: desfaz junto as vendas do faturamento (notas, contas a receber e estoque).
// Pede a justificativa e a confirmação de identidade, como os demais cancelamentos.
export default function CancelarOSModal({ os, onSalvo, onCancelar }: Props) {
  const [justificativa, setJustificativa] = useState('');
  const [confirmandoSenha, setConfirmandoSenha] = useState(false);
  const [erro, setErro] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  const cancelar = async () => {
    setEnviando(true);
    setErro('');
    setErros({});

    try {
      await ordensServicoService.cancelar(os.numOdS, {
        justificativaCancelamento: justificativa,
      });
      onSalvo();
    } catch (err) {
      if (err instanceof ApiError && err.erros) {
        setErros(err.erros);
      } else {
        setErro((err as Error).message);
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <FormModal
        titulo={`Cancelar ordem de serviço ${os.numOdS}`}
        erro={erro}
        onFechar={onCancelar}
        onSubmit={(evento) => {
          evento.preventDefault();
          setConfirmandoSenha(true);
        }}
      >
        <p>
          As vendas geradas pelo faturamento desta OS (notas fiscais e contas a receber) também
          serão canceladas, e as peças voltam ao estoque. Não é possível cancelar se alguma conta a
          receber já foi baixada.
        </p>

        <FormSecao>
          <FormCampo
            label="Justificativa do cancelamento"
            obrigatorio
            colunas={12}
            htmlFor="justificativaCancelamento"
            erro={erros.justificativaCancelamento}
          >
            <input
              id="justificativaCancelamento"
              value={justificativa}
              onChange={(evento) => setJustificativa(evento.target.value.toUpperCase())}
              maxLength={255}
              required
              autoFocus
            />
          </FormCampo>
        </FormSecao>

        <FormAcoes>
          <Botao type="button" $variante="secundario" onClick={onCancelar}>
            Voltar
          </Botao>
          <Botao type="submit" $variante="perigo" disabled={enviando || !justificativa.trim()}>
            {enviando ? 'Cancelando…' : 'Confirmar cancelamento'}
          </Botao>
        </FormAcoes>
      </FormModal>

      {confirmandoSenha && (
        <ConfirmarSenhaModal
          onConfirmar={() => {
            setConfirmandoSenha(false);
            void cancelar();
          }}
          onCancelar={() => setConfirmandoSenha(false)}
        />
      )}
    </>
  );
}
