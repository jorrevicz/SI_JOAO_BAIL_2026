import { createGlobalStyle } from 'styled-components';

export const MainGlobalStyles = createGlobalStyle`
  *, *::before, *::after {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  html {
    font: ${({ theme }) => theme.tipografia.base};
    color: ${({ theme }) => theme.cores.texto};
    background: ${({ theme }) => theme.cores.fundo};
    -webkit-font-smoothing: antialiased;
  }

  body {
    min-height: 100vh;
  }

  a {
    color: inherit;
  }

  button {
    font-family: inherit;
    cursor: pointer;
  }

  input, select, textarea {
    font-family: inherit;
    font-size: inherit;
  }

  /*
   * Valores numéricos alinhados à direita (mesma convenção das tabelas): campos
   * type="number", campos com teclado numérico/decimal (CPF/CNPJ, CEP, telefone,
   * códigos de consulta…) e campos de texto marcados com a classe "numerico"
   * (chave do documento, RG, inscrição estadual, totais somente leitura…).
   */
  input[type="number"],
  input[inputmode="numeric"],
  input[inputmode="decimal"],
  input.numerico {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
`;

