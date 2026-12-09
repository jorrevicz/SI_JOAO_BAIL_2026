import styled from 'styled-components';
import { NavLink } from 'react-router-dom';

// Largura da coluna do ícone do grupo: a linha vertical dos sublinks fica no centro dela.
const LARGURA_ICONE = 20;

export const NavGrupo = styled.div`
  display: flex;
  flex-direction: column;
`;

export const NavGrupoBotao = styled.button<{ $ativo: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.espacamento.sm};
  width: 100%;
  padding: ${({ theme }) => theme.espacamento.sm};
  border: none;
  border-radius: ${({ theme }) => theme.borda.raio};
  background: transparent;
  color: ${({ theme, $ativo }) => ($ativo ? theme.cores.texto : theme.cores.textoSecundario)};
  font: inherit;
  font-size: ${({ theme }) => theme.tipografia.tamanho.sm};
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: color 0.15s;

  span {
    flex: 1;
  }

  &:hover {
    color: ${({ theme }) => theme.cores.texto};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.cores.primaria};
    outline-offset: 1px;
  }
`;

export const NavGrupoIcone = styled.span`
  display: inline-flex;
  flex: 0 0 ${LARGURA_ICONE}px !important;
`;

// Hierarquia do grupo: só uma linha vertical à esquerda, alinhada ao centro do ícone.
export const NavSubLinks = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 2px 0 ${({ theme }) => theme.espacamento.sm};
  margin-left: calc(${({ theme }) => theme.espacamento.sm} + ${LARGURA_ICONE / 2}px);
  padding-left: ${({ theme }) => theme.espacamento.sm};
  border-left: 1.5px solid ${({ theme }) => theme.cores.borda};
`;

export const NavSubLink = styled(NavLink)`
  display: block;
  padding: 6px ${({ theme }) => theme.espacamento.sm};
  border-radius: 8px;
  color: ${({ theme }) => theme.cores.textoSecundario};
  text-decoration: none;
  font-size: ${({ theme }) => theme.tipografia.tamanho.sm};
  transition:
    background 0.15s,
    color 0.15s,
    box-shadow 0.15s;

  &:hover {
    color: ${({ theme }) => theme.cores.texto};
  }

  &.active {
    background: ${({ theme }) => theme.cores.fundo};
    color: ${({ theme }) => theme.cores.texto};
    font-weight: 600;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1);
  }
`;

// Altura do cabeçalho: a sidebar fica presa logo abaixo dele.
const ALTURA_CABECALHO = '56px';

// Cabeçalho fixo no topo, acima da sidebar e do conteúdo; a marca fica à esquerda.
export const Cabecalho = styled.header`
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  height: ${ALTURA_CABECALHO};
  padding: 0 ${({ theme }) => theme.espacamento.lg};
  background: ${({ theme }) => theme.cores.fundo};
  border-bottom: 1px solid ${({ theme }) => theme.cores.borda};
  flex-shrink: 0;
`;

// Sidebar e conteúdo, lado a lado, abaixo do cabeçalho.
export const Corpo = styled.div`
  display: flex;
  flex: 1;

  @media (max-width: 768px) {
    flex-direction: column;
  }
`;

export const Marca = styled(NavLink)`
  display: block;
  color: ${({ theme }) => theme.cores.texto};
  text-decoration: none;

  h1 {
    font-size: ${({ theme }) => theme.tipografia.tamanho.md};
    font-weight: 600;
    white-space: nowrap;
  }
`;

export const Shell = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 100vh;
`;

export const Sidebar = styled.aside`
  width: 240px;
  height: calc(100vh - ${ALTURA_CABECALHO});
  position: sticky;
  top: ${ALTURA_CABECALHO};
  background: ${({ theme }) => theme.cores.fundoSecundario};
  border-right: 1px solid ${({ theme }) => theme.cores.borda};
  /* Sem recuo à direita: a barra de rolagem do menu fica colada à borda da sidebar. */
  padding: ${({ theme }) => `${theme.espacamento.lg} 0 ${theme.espacamento.lg} ${theme.espacamento.md}`};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.espacamento.lg};
  flex-shrink: 0;

  nav {
    display: flex;
    flex-direction: column;
    gap: ${({ theme }) => theme.espacamento.xs};
    /* Barra sempre visível ( mesmo sem conteúdo para rolar ), como nas tabelas. */
    overflow-y: scroll;
    flex: 1;
    /* Espaço entre as setas de expansão e a barra de rolagem. */
    padding-right: ${({ theme }) => theme.espacamento.sm};

    /* Mesmo estilo da barra das tabelas ( TabelaWrapper, components/tabela/style.ts ). */
    &::-webkit-scrollbar {
      width: 16px;
    }

    &::-webkit-scrollbar-track {
      background: ${({ theme }) => theme.cores.fundoSecundario};
    }

    &::-webkit-scrollbar-thumb {
      background: ${({ theme }) => theme.cores.textoSecundario};
      border: 3px solid ${({ theme }) => theme.cores.fundoSecundario};
      border-radius: 8px;

      &:hover {
        background: ${({ theme }) => theme.cores.texto};
      }
    }

    /* Firefox: sem o pseudo-elemento ( no Chrome 121+, estas propriedades anulariam o de cima ). */
    @supports not selector(::-webkit-scrollbar) {
      scrollbar-width: auto;
      scrollbar-color: ${({ theme }) => `${theme.cores.textoSecundario} ${theme.cores.fundoSecundario}`};
    }
  }

  @media (max-width: 768px) {
    width: 100%;
    height: auto;
    position: static;
    border-right: none;
    border-bottom: 1px solid ${({ theme }) => theme.cores.borda};
    padding: ${({ theme }) => theme.espacamento.md};

    nav {
      overflow-y: visible;
    }
  }
`;

export const Conteudo = styled.main`
  flex: 1;
  padding: ${({ theme }) => theme.espacamento.lg};
  overflow-y: auto;
`;
