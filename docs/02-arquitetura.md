# 02 — Arquitetura

## Estilo arquitetural

O sistema é uma **Web API REST** com frontend SPA desacoplado, seguindo a stack
**PERN**:

- **P**ostgreSQL — banco de dados relacional.
- **E**xpress — framework HTTP do backend.
- **R**eact — biblioteca de interface (SPA).
- **N**ode.js — runtime do backend.

Linguagem única em todo o projeto: **TypeScript**.
Ferramentas e versões em [Stack Tecnológica](03-stack-tecnologica.md).

```
+------------------+
|   Frontend SPA   |
|  (React + Vite)  |
+------------------+
         |
         |  HTTP/JSON (REST)
         |
+------------------+
|   Backend API    |
|  (Express/Node)  |
+------------------+
         |
         |  postgres.js (driver SQL)
         |
+------------------+
|    PostgreSQL    |
+------------------+
```

## Estrutura de diretórios (raiz do projeto)

```
/Backend
  /DB                  → migrations SQL, seed
    /migrations        → migrations SQL versionadas (node-pg-migrate)
    seed.ts            → dados iniciais (idempotente; cadastros em seedCadastros.ts, cenários em seedCenarios.ts)
  /src                 → código-fonte da API
    /lib               → instância compartilhada do cliente postgres.js (`sql`)
    /db                → arquivos relacionados ao postgresql
      /migrations      → migrations feitas com postgre.js
      /types           → tipos das tabelas gerados pelo kanel (introspecção)
    /modules           → um subdiretório por subdomínio de negócio
      /health          → health check (health.routes.ts + health.controller.ts)
      /paises          → CRUD de Países (schema, controller, service, repository, routes)
      /estados         → CRUD de Estados (mesmo padrão de 5 arquivos)
      /cidades         → CRUD de Cidades (mesmo padrão de 5 arquivos)
      ...
    /shared            → utilitários transversais a todos os módulos
      /errors          → AppError (exceção de domínio com status HTTP)
      /middleware      → authMiddleware (stub) e errorHandler (central)
      /transaction     → withTransaction (wrapper de sql.begin)
      /validation      → validate (middleware Zod; 400 com erros por campo)
    /types             → augmentações de tipos Express (codUser em Request)
    /__tests__         → testes Vitest (infraestrutura + integração de repositórios)
    app.ts             → instância Express (rotas e middlewares)
    server.ts          → bootstrap (escuta na porta; encerra `sql` no shutdown)
  kanel.config.cjs          → configuração do kanel (geração de tipos)
  database.config.json      → configuração do node-pg-migrate (migrations)
  package.json         → scripts de migrate/seed/types:gen; node-pg-migrate lê DATABASE_URL do .env
/Frontend
  /src                 → código-fonte da SPA React
    /assets            → arquivos estáticos (imagens, fontes, ícones)
    /components        → componentes reutilizáveis (cada um com index.tsx e/ou style.ts)
      /layout          → shell de navegação responsivo (sidebar + conteúdo)
      /pagina          → blocos de página (Toolbar, busca, Alerta, Breadcrumb, tooltip)
      /tabela          → estilos da tabela de dados (TanStack Table) e paginação
      /modal           → modal de formulário (ModalCard, Campo, ErroCampo, ações)
      /botao           → botão base (variantes primário/secundário/perigo)
      /botaoConsultar  → botão que navega para o filho passando contexto por query params
    /hooks             → hooks React customizados compartilhados entre páginas
      tabela.ts        → useTabelaOrdenada (estado de ordenação do TanStack Table)
    /pages             → páginas por rota (cada uma com index.tsx + *Form.tsx + style.ts)
      /home            → placeholder inicial
      /paises          → lista + PaisForm (CRUD em modal)
      /estados         → lista + EstadoForm (filtra por país via query param)
      /cidades         → lista + CidadeForm (filtra por estado via query param)
    /services          → clientes HTTP (axios); um arquivo por domínio de API
      api.tsx          → instância axios + classe ApiError (mensagem + erros por campo)
      paises.ts        → serviço de Países (estados.ts e cidades.ts no mesmo padrão)
    /styles            → estilos globais
      globalStyles.ts  → createGlobalStyle (reset e variáveis CSS globais)
    /themes            → tokens de design (cores, tipografia, espaçamentos)
    /utils             → funções utilitárias puras (queryParams, formatters, etc.)
    main.tsx           → ponto de entrada React (monta a árvore e injeta globalStyles)
/docs                  → esta base de conhecimento
```

## Camadas sugeridas do backend (`/Backend/src`)

A separação abaixo materializa a POO e mantém as regras de negócio fora do
transporte HTTP. Não é imposta pela documentação original, mas é a convenção
recomendada para esta base:

| Camada | Responsabilidade |
|--------|------------------|
| **Routes** | Mapeia URLs REST para controllers. |
| **Controllers** | Traduz HTTP ⇄ domínio; validação de entrada; orquestra services. |
| **Services / Domain** | Regras de negócio (classes do domínio e suas operações). |
| **Repositories / Data** | Acesso a dados via postgres.js (SQL escrito à mão, parametrizado); isola o banco do domínio. |
| **Migrations SQL** | Definição do banco em SQL versionado por node-pg-migrate (em `/Backend/src/db/migrations`). |

Cada subdomínio de [Modelo de Domínio](05-modelo-de-dominio.md) tende a virar um
módulo nessa estrutura (ex.: localização, parceiros, produtos, financeiro, compras,
fiscal, acesso).

## Acesso a dados (postgres.js)

A camada de repositórios usa o cliente **postgres.js** (`sql`) com SQL escrito à mão.
Convenções obrigatórias de cada repository (detalhes em
[Segurança](08-seguranca-e-autenticacao.md) e [Stack](03-stack-tecnologica.md)):

- **Valores sempre por interpolação de template** (`sql\`... WHERE x = ${valor}\``) — o
  postgres.js os envia como parâmetros, nunca como texto concatenado (defesa SQLi, RNF05).
- **Identificadores dinâmicos** (coluna de ordenação, nome de tabela) apenas via
  `sql(coluna)` a partir de uma **whitelist** — nunca interpolar string crua.
- **Soft delete:** "remover" é `UPDATE ... SET isActive = false`. A listagem (`List`) e a busca por
  código (`FindById`) dos cadastros **não** filtram `isActive` — os inativos também são devolvidos e o
  Frontend os exibe ao final das tabelas (`getSortedRowModelInativosAoFinal`, em `hooks/tabela.ts`).
  Continuam filtrando `isActive = true`: `Update`/`Delete`, as checagens de dependentes
  (`HasDependents`), as listas de itens embutidos (Parcelas, checklist/serviços/peças da OS) e as
  leituras internas de movimentação (ex.: `FindByIdForUpdate` de Produtos).
- **Auditoria:** toda escrita preenche `codUser`, `dtCriacao`/`dtEdicao`.
- **Paginação por cursor** sobre o `codX` (sem `OFFSET`) — ver
  [Modelo de Dados](06-modelo-de-dados.md#princípios-de-modelagem).
- **Listagem enriquecida (DTO com JOIN):** o `List` devolve, além das colunas da tabela, a
  descrição de cada FK exibida nas tabelas do Frontend, obtida por `LEFT JOIN` com a tabela
  pai (LEFT porque várias FKs são anuláveis — o campo vem `null`). O alias segue o nome da
  coluna do pai e o tipo da linha é uma interface `XListagem extends X` no repository e no
  service do Frontend; `FindById`/`Create`/`Update` não mudam. Todas as colunas são
  qualificadas pelo alias da tabela principal (`cidade."codCidade"`), para não ficarem
  ambíguas com o pai. Campos acrescentados:

  | Listagem (`GET`) | Campos |
  |---|---|
  | `/api/estados` | `pais` |
  | `/api/cidades` | `estado` |
  | `/api/veiculos` | `estado` |
  | `/api/clientes`, `/api/fornecedores` | `cidade`, `condicaoPagamento` |
  | `/api/transportadoras` | `cidade`, `placaVeiculo` |
  | `/api/ordens-servico` | `cliente`, `nomeAparelho` (no detalhe, `aparelho` é o objeto completo) |
  | `/api/contas-pagamento` | `fornecedor`, `formaDePag` |
  | `/api/contas-receber` | `cliente`, `formaDePag` |
  | `/api/compras` | `fornecedor`, `transportadora`, `condicaoPagamento` |
  | `/api/funcionarios` | `cidade`, `cargo` |
  | `/api/ordens-servico/:numOdS` (`servicos`) | `funcionario` (responsável pela execução) |

  O custo é uma busca pela PK do pai por linha da página (`Nested Loop` + `Memoize`): com
  50 mil linhas, cerca de +0,1 ms por requisição de 50–100 registros.
- **Atomicidade:** operações multi-tabela usam `withTransaction` (wrapper de `sql.begin`).
- **Tipos das linhas** vêm dos arquivos gerados pelo **kanel** em `src/db`; DTOs de entrada
  são validados e tipados por **Zod**.
- Erros do Postgres (ex.: `23505` unique, `23503` FK / RN002) são mapeados para `AppError`
  com mensagem em português no `errorHandler`.

## Padrão de API REST

Convenção recomendada (pluralize o recurso, use o nome de domínio em português ou seu
equivalente em inglês de forma consistente no código):

```
GET    /api/paises          → consultar (lista)
GET    /api/paises/:id      → consultar (um)
POST   /api/paises          → adicionar
PUT    /api/paises/:id      → editar
DELETE /api/paises/:id      → remover
```

A coluna **consultas primeiro** do [Roadmap](09-roadmap.md) significa implementar os
`GET` de cada recurso antes dos demais verbos.

Quando um formulário depende de um **código de documento** (chave natural) que precisa
ser validado — formato e inexistência prévia no banco — antes de liberar a edição dos
demais campos, o padrão é uma rota de consulta dedicada, sem efeito colateral:

```
GET /api/compras/validar?numero=...&modelo=...&serie=...&codForn=...   → valida antes de criar
```

A chave validada é a **chave completa** da entidade: nas compras inclui o fornecedor
(`codForn`) e nas contas a pagar/receber, o fornecedor/cliente e a `parcela` — o mesmo
número de nota pode existir para parceiros diferentes, e cada parcela é um registro.

Ver [Compras](05-modelo-de-dominio.md#6-compras) (RN007) para o primeiro uso desse
padrão.

## Validação de entrada e erros por campo (RNF05, RNF07)

A validação de payload é feita **no Backend**, pelo middleware `validate(schema)`
(`src/shared/validation/validate.ts`) com os schemas Zod de cada módulo (`*.schema.ts`).
Quando o `safeParse` falha, a resposta **400** carrega tanto a `mensagem` agregada quanto um
**mapa de erros por campo**, derivado de `issue.path` do Zod:

```jsonc
// 400 — falha de validação
{ "mensagem": "...", "erros": { "pais": "...", "sigla": "..." } }
```

Os demais erros (conflito/dependentes via `errorHandler` — `23505` → 409, `23503` → 409, ou
500) respondem **apenas com `mensagem`**, sem o mapa `erros`.

Esse contrato é o que sustenta a **validação backend-driven** do Frontend: como os nomes dos
campos no schema Zod, no payload e no estado dos formulários coincidem, o Frontend mapeia
`erros[campo]` direto para cada input — **sem duplicar schema nem adicionar Zod no Frontend**.
A camada axios expõe a classe `ApiError` (que carrega `erros`), e cada formulário renderiza a
mensagem sob o campo correspondente. Detalhes e alternativas descartadas em
[Validação de formulários (backend-driven)](ref/validacao-frontend-backend-driven.md).

## Estratégia de testes (TDD)

Todo *service* de backend é desenvolvido com **Test-Driven Development**:
ciclo **Red → Green → Refactor** antes de avançar para o próximo método.

| Tipo | Alvo | Ferramenta | Isolamento |
|------|------|-----------|------------|
| **Unitário** | Services / Domain | Vitest | Repositório mockado (`vi.fn()`) |
| **Integração** | Routes / Controllers | Vitest + `supertest` | Banco de teste descartável |
| **Integração** | Repositories / Data | Vitest | Banco de teste, cada teste em transação revertida (rollback) |

Regras:
- Escreva o teste **antes** do código de produção; ele deve falhar na primeira execução.
- Testes de *service* **não** acessam banco — mockam o repositório.
- Testes de rota cobrem os verbos implementados (GET, POST, PUT, DELETE) e os casos
  de erro (400 validação, 404 não encontrado, 409 conflito/dependentes).
- Nenhum *service* novo ou modificado é considerado concluído sem cobertura de testes.
- **Duas configs do Vitest:** `vitest.config.unit.ts` (services, cálculos e utilitários,
  sem banco e sem `globalSetup`; `DATABASE_URL` aponta para um valor inválido de propósito) e
  `vitest.config.integration.ts` (`*.repository.test.ts` e `*.routes.test.ts`, com banco).
  Scripts: `npm run test:unit`, `npm run test:int` e `npm test` (os dois, em sequência).
- **Banco de teste separado e descartável:** `npm test` nunca toca o banco de
  desenvolvimento. O `globalSetup` da config de integração (`src/__tests__/setup/globalSetup.ts`) deriva
  `<banco>_test` de `DATABASE_URL`, descarta e recria esse banco vazio, aplica todas as
  migrations (node-pg-migrate) e aponta `DATABASE_URL` para ele; ao terminar a suíte o banco
  é descartado (`DROP DATABASE ... WITH (FORCE)`). Não há seed: cada teste cria as próprias
  dependências pelas fixtures de `src/__tests__/helpers/fixtures.ts`.
- **Arquivos de integração rodam em série** (`fileParallelism: false`) sobre esse mesmo banco
  — os testes de rota comitam dados e os removem no `afterAll`. Mesmo assim, não use valores fixos em colunas
  únicas (sigla/DDI de país etc.) em testes de repository — use as fixtures — e não compare
  contagens globais em testes de rota (procure o próprio registro).

## Documentos relacionados

- [Stack Tecnológica](03-stack-tecnologica.md) — ferramentas concretas de cada camada.
- [Modelo de Domínio](05-modelo-de-dominio.md) — as classes que vivem na camada de domínio.
- [Modelo de Dados](06-modelo-de-dados.md) — o esquema que as migrations SQL materializam.
- [Segurança e Autenticação](08-seguranca-e-autenticacao.md) — middleware de auth e auditoria.
- [Princípios de Engenharia](12-principios-de-engenharia.md#1-programação-orientada-a-objetos-poo) - lista de princípios adotados para o projeto.
