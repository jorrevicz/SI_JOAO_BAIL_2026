// Valor total da OS — calculado a cada leitura, nunca persistido (3FN). Soma em centavos
// inteiros, como no cálculo da compra. O orçamento de peças não entra: só o que foi
// executado (serviços) e efetivamente substituído (peças).
import { DeCentavos, ParaCentavos } from '../compras/compras.calculo';

export function CalcularValorTotalOS(
  servicos: { qtdServico: number; vlrUnitario: string }[],
  substituicaoPecas: { qtdPeca: number; vlrUnitarioPeca: string }[]
): string {
  const totalServicos = servicos.reduce(
    (soma, item) => soma + item.qtdServico * ParaCentavos(item.vlrUnitario),
    0
  );
  const totalPecas = substituicaoPecas.reduce(
    (soma, item) => soma + item.qtdPeca * ParaCentavos(item.vlrUnitarioPeca),
    0
  );

  return DeCentavos(totalServicos + totalPecas);
}
