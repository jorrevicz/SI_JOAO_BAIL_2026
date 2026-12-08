// Peso líquido = peso bruto × estoque. Sem um dos dois, não há o que calcular.
export function CalcularPesoLiquido(
  pesoBruto: number | string | null,
  estoque: number | null
): number | null {
  if (pesoBruto == null || pesoBruto === '' || estoque == null) {
    return null;
  }

  return Number(pesoBruto) * estoque;
}
