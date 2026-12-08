import styled from 'styled-components';

export const TabelaWrapper = styled.div`
  border-radius: ${({ theme }) => theme.borda.raio};
  box-shadow: ${({ theme }) => theme.sombra.card};
  overflow: auto;
  height: clamp(400px, 65vh, 900px);

  /*
   * Barras de rolagem sempre visíveis: sem estilo próprio, o navegador (macOS e, às vezes,
   * Chrome/Edge) usa barras "overlay", que somem quando não se está rolando — numa tabela
   * mais larga que a tela não há sinal de que existem colunas à direita. Estilizar o
   * pseudo-elemento faz o Chrome/Edge/Safari desenhar uma barra fixa, que ocupa espaço.
   */
  &::-webkit-scrollbar {
    width: 16px;
    height: 16px;
  }

  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.cores.fundoSecundario};
  }

  /* Polegar em cinza escuro para contrastar com o fundo branco/claro da tabela. */
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.cores.textoSecundario};
    border: 3px solid ${({ theme }) => theme.cores.fundoSecundario};
    border-radius: 8px;

    &:hover {
      background: ${({ theme }) => theme.cores.texto};
    }
  }

  &::-webkit-scrollbar-corner {
    background: ${({ theme }) => theme.cores.fundoSecundario};
  }

  /*
   * Firefox não tem o pseudo-elemento: usa as propriedades padrão. Elas ficam restritas a
   * ele porque, no Chrome 121+, definir scrollbar-color/scrollbar-width faz o navegador
   * ignorar o ::-webkit-scrollbar acima.
   */
  @supports not selector(::-webkit-scrollbar) {
    scrollbar-width: auto;
    scrollbar-color: ${({ theme }) => `${theme.cores.textoSecundario} ${theme.cores.fundoSecundario}`};
  }
`;

export const Tabela = styled.table`
  width: 100%;
  border-collapse: collapse;
  background: ${({ theme }) => theme.cores.fundo};

  th,
  td {
    padding: ${({ theme }) => `${theme.espacamento.sm} ${theme.espacamento.md}`};
    text-align: left;
    border-bottom: 1px solid ${({ theme }) => theme.cores.borda};
    font-size: ${({ theme }) => theme.tipografia.tamanho.sm};
  }

  th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: ${({ theme }) => theme.cores.fundoSecundario};
    font-weight: 600;
    color: ${({ theme }) => theme.cores.texto};
    cursor: pointer;
    user-select: none;
    white-space: nowrap;

    &:hover {
      background: ${({ theme }) => theme.cores.borda};
    }
  }

  tbody tr:last-child td {
    border-bottom: none;
  }

  tbody tr:hover {
    background: ${({ theme }) => theme.cores.fundoSecundario};
  }

  /* Registros inativos: fundo mais escuro e texto apagado (ficam ao final da tabela). */
  tbody tr.inativo {
    background: ${({ theme }) => theme.cores.fundoInativo};
    color: ${({ theme }) => theme.cores.textoSecundario};
  }

  tbody tr.inativo:hover {
    background: ${({ theme }) => theme.cores.borda};
  }

  td:last-child {
    display: flex;
    gap: ${({ theme }) => theme.espacamento.sm};
  }

  /* Valores numéricos (códigos, quantidades, valores, percentuais) alinhados à direita. */
  th.numerico,
  td.numerico {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  td.numerico:last-child {
    justify-content: flex-end;
  }
`;

export const TrSelecionavel = styled.tr<{ $selecionado?: boolean }>`
  cursor: pointer;

  ${({ theme, $selecionado }) =>
    $selecionado && `background: ${theme.cores.primaria}20 !important;`}
`;

export const RodapeTabela = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: ${({ theme }) => theme.espacamento.sm};
`;

export const Paginacao = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.espacamento.sm};
`;

export const PaginacaoInfo = styled.span`
  font-size: ${({ theme }) => theme.tipografia.tamanho.sm};
  color: ${({ theme }) => theme.cores.textoSecundario};
  white-space: nowrap;
`;

export const InfoBlock = styled.span`
  display: block;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;
