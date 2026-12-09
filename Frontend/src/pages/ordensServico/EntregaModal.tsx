import { useState } from 'react';
import { ApiError } from '../../services/api';
import { ordensServicoService, type OrdemServico } from '../../services/ordensServico';
import { FormModal, FormSecao, FormCampo, FormAcoes, Botao } from './style';

interface Props {
  os: OrdemServico;
  onSalvo: () => void;
  onCancelar: () => void;
}

// Entrega da OS concluída (faturada): registra quem retirou o equipamento.
export default function EntregaModal({ os, onSalvo, onCancelar }: Props) {
  const [entreguePara, setEntreguePara] = useState('');
  const [erro, setErro] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const submit = async (evento: React.SyntheticEvent) => {
    evento.preventDefault();
    setSalvando(true);
    setErro('');
    setErros({});

    try {
      await ordensServicoService.entregar(os.numOdS, { entreguePara });
      onSalvo();
    } catch (err) {
      if (err instanceof ApiError && err.erros) {
        setErros(err.erros);
      } else {
        setErro((err as Error).message);
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <FormModal
      titulo={`Entregar ordem de serviço ${os.numOdS}`}
      erro={erro}
      onFechar={onCancelar}
      onSubmit={submit}
    >
      <FormSecao>
        <FormCampo
          label="Entregue para"
          obrigatorio
          colunas={12}
          htmlFor="entreguePara"
          erro={erros.entreguePara}
        >
          <input
            id="entreguePara"
            value={entreguePara}
            onChange={(evento) => setEntreguePara(evento.target.value.toUpperCase())}
            maxLength={128}
            placeholder="Nome de quem retirou o equipamento"
            required
            autoFocus
          />
        </FormCampo>
      </FormSecao>

      <FormAcoes>
        <Botao type="button" $variante="secundario" onClick={onCancelar}>
          Cancelar
        </Botao>
        <Botao type="submit" disabled={salvando || !entreguePara.trim()}>
          {salvando ? 'Salvando…' : 'Registrar entrega'}
        </Botao>
      </FormAcoes>
    </FormModal>
  );
}
