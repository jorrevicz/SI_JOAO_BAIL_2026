import { FormSecao, FormCampo } from './style';

interface Props {
  pecas: { vlrPv: string; aprovado: boolean }[];
}

// Resumo exibido abaixo da tabela do orçamento de peças (diagnóstico e consulta da OS):
// quantas peças ainda aguardam a decisão do cliente e o total das aprovadas. Sem peça
// orçada não há o que resumir.
export function ResumoOrcamentoPecas({ pecas }: Props) {
  if (pecas.length === 0) {
    return null;
  }

  const pendentes = pecas.filter((item) => !item.aprovado).length;
  const totalAprovado = pecas
    .filter((item) => item.aprovado)
    .reduce((soma, item) => soma + Number(item.vlrPv), 0);

  return (
    <FormSecao>
      <FormCampo label="Peças pendentes" colunas={1}>
        <input className="numerico" disabled readOnly value={pendentes} />
      </FormCampo>
      <FormCampo label="Total estimado (R$)" colunas={2}>
        <input className="numerico" disabled readOnly value={totalAprovado.toFixed(2)} />
      </FormCampo>
    </FormSecao>
  );
}
