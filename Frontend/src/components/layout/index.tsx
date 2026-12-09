import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Shell,
  Cabecalho,
  Corpo,
  Sidebar,
  Marca,
  Conteudo,
  NavGrupo,
  NavGrupoBotao,
  NavGrupoIcone,
  NavSubLinks,
  NavSubLink,
} from './style';
import {
  IconeCaixa,
  IconeCarteira,
  IconeFerramenta,
  IconeGlobo,
  IconePessoas,
  IconeSeta,
} from './icones';

interface GrupoMenu {
  titulo: string;
  Icone: (props: { tamanho?: number }) => React.ReactElement;
  links: { rota: string; rotulo: string }[];
}

const GRUPOS: GrupoMenu[] = [
  {
    titulo: 'Geográfico',
    Icone: IconeGlobo,
    links: [
      { rota: '/paises', rotulo: 'Países' },
      { rota: '/estados', rotulo: 'Estados' },
      { rota: '/cidades', rotulo: 'Cidades' },
    ],
  },
  {
    titulo: 'Catálogo',
    Icone: IconeCaixa,
    links: [
      { rota: '/categorias', rotulo: 'Categorias' },
      { rota: '/produtos', rotulo: 'Produtos' },
    ],
  },
  {
    titulo: 'Parceiros',
    Icone: IconePessoas,
    links: [
      { rota: '/fornecedores', rotulo: 'Fornecedores' },
      { rota: '/transportadoras', rotulo: 'Transportadoras' },
      { rota: '/veiculos', rotulo: 'Veículos' },
      { rota: '/clientes', rotulo: 'Clientes' },
    ],
  },
  {
    titulo: 'Financeiro',
    Icone: IconeCarteira,
    links: [
      { rota: '/condicoes-pagamento', rotulo: 'Condições de Pagamento' },
      { rota: '/formas-pagamento', rotulo: 'Formas de Pagamento' },
      { rota: '/compras', rotulo: 'Compras' },
      { rota: '/vendas', rotulo: 'Vendas' },
      { rota: '/notas-fiscais', rotulo: 'Notas Fiscais' },
      { rota: '/contas-pagamento', rotulo: 'Contas a Pagar' },
      { rota: '/contas-receber', rotulo: 'Contas a Receber' },
    ],
  },
  {
    titulo: 'Atendimento',
    Icone: IconeFerramenta,
    links: [
      { rota: '/ordens-servico', rotulo: 'Ordens de Serviço' },
      { rota: '/procedimentos', rotulo: 'Procedimentos' },
      { rota: '/cargos', rotulo: 'Cargos' },
      { rota: '/funcionarios', rotulo: 'Funcionários' },
      { rota: '/servicos', rotulo: 'Serviços' },
      { rota: '/pecas', rotulo: 'Peças' },
    ],
  },
];

const grupoDaRota = (caminho: string) =>
  GRUPOS.find((grupo) => grupo.links.some((link) => caminho.startsWith(link.rota)))?.titulo;

export default function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  // Grupos expandidos: todos começam abertos; o grupo da página atual reabre ao navegar.
  const [abertos, setAbertos] = useState<Set<string>>(
    () => new Set(GRUPOS.map((grupo) => grupo.titulo))
  );

  // Ao navegar para outra página, abre o grupo dela ( ajuste de estado durante a renderização,
  // sem efeito ).
  const [rotaAnterior, setRotaAnterior] = useState(pathname);

  if (rotaAnterior !== pathname) {
    setRotaAnterior(pathname);
    const atual = grupoDaRota(pathname);

    if (atual && !abertos.has(atual)) {
      setAbertos(new Set([...abertos, atual]));
    }
  }

  const alternar = (titulo: string) =>
    setAbertos((anteriores) => {
      const proximos = new Set(anteriores);

      if (proximos.has(titulo)) {
        proximos.delete(titulo);
      } else {
        proximos.add(titulo);
      }

      return proximos;
    });

  return (
    <Shell>
      <Cabecalho>
        <Marca to="/">
          <h1>KANEKO INFORMÁTICA</h1>
        </Marca>
      </Cabecalho>
      <Corpo>
        <Sidebar>
          <nav>
            {GRUPOS.map(({ titulo, Icone, links }) => {
              const aberto = abertos.has(titulo);
              const idSubLinks = `menu-${titulo}`;

              return (
                <NavGrupo key={titulo}>
                  <NavGrupoBotao
                    type="button"
                    aria-expanded={aberto}
                    aria-controls={idSubLinks}
                    $ativo={grupoDaRota(pathname) === titulo}
                    onClick={() => alternar(titulo)}
                  >
                    <NavGrupoIcone>
                      <Icone />
                    </NavGrupoIcone>
                    <span>{titulo}</span>
                    <IconeSeta aberto={aberto} />
                  </NavGrupoBotao>

                  {aberto && (
                    <NavSubLinks id={idSubLinks}>
                      {links.map(({ rota, rotulo }) => (
                        <NavSubLink key={rota} to={rota}>
                          {rotulo}
                        </NavSubLink>
                      ))}
                    </NavSubLinks>
                  )}
                </NavGrupo>
              );
            })}
          </nav>
        </Sidebar>
        <Conteudo>{children}</Conteudo>
      </Corpo>
    </Shell>
  );
}
