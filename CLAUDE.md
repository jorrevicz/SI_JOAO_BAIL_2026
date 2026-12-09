# CLAUDE.md

Guia para o Claude Code ao trabalhar neste repositório. Leia antes de gerar ou alterar código.

## O que é este projeto

Sistema de gestão (ERP enxuto) para a **Kaneko Informática** — empresa de
assistência técnica e revenda de produtos de informática, sem sistema prévio.
Operação central: **Ordem de Serviço (OS)** — ciclo completo de recebimento,
diagnóstico, reparo e entrega de equipamentos. Módulos de suporte: cadastro,
compra e financeiro. Web API REST + SPA.

> **Estado atual (Fase 1 concluída):**
> Fase 0 (EP-00 a EP-03) e EP-13 (Prisma → postgres.js + node-pg-migrate + kanel) concluídos:
> schema migrado em formas normais, seed idempotente e infraestrutura base (`AppError`,
> `errorHandler`, `withTransaction`, `authMiddleware` stub, `validate`).
>
> **EP-04 — Cadastros geográficos (Países, Estados, Cidades) concluído:** CRUDs no backend em
> 4 camadas (`schema → controller → service → repository → routes`), com testes de service,
> repository (rollback) e rota (`supertest`); migration de índices únicos `Paises(ddi)` e
> `Estados(codPais, uf)` (`23505` → 409 PT). **Frontend bootstrapado (EP-11)** — Vite + React +
> TS + styled-components + React Router + axios — e **telas geográficas (T-113)** entregues
> (TanStack Table, navegação hierárquica por query params, formulários em modal).
>
> **Validação de formulários backend-driven:** o Backend (Zod) é a única fonte de verdade; a
> resposta 400 traz `erros: { campo: mensagem }` e o Frontend mapeia por campo via `ApiError`
> (sem duplicar schema/Zod no Frontend) — ver
> [docs/ref/validacao-frontend-backend-driven.md](docs/ref/validacao-frontend-backend-driven.md).
>
> **EP-05 — Catálogo (Lote 2A) concluído:** Categorias e Produtos com CRUDs em 4 camadas,
> testes (service, repository com rollback, routes supertest) e telas frontend (tabela com
> navegação hierárquica Categorias → Produtos por query param, formulário em modal com
> seleção de categoria). NCM/SH foi **descartada** (classificação fiscal/tributária fora de escopo).
>
> **Produto ↔ Categoria é N:N:** a FK 1:N `Produtos.codCategoria` foi removida; o vínculo vive
> na associativa `ProdutoCategoria` (FKs puras, sem auditoria, remoção física), exposta pelo
> módulo `produto-categorias` (`GET /api/produto-categorias?codProduto=N`). O produto exige
> **ao menos uma** categoria e a lista é gerenciada de forma embutida e atômica dentro do
> formulário de produto — mesmo padrão de Condição de Pagamento × Parcelas, porém com
> reconciliação por **diferença de conjuntos** (o vínculo não tem payload além das duas FKs).
>
> **Número do documento com 9 dígitos:** `numero` de `Compras`/`CompraProduto`/`ContasAPagar`/
> `ContasAReceber` passou de `VarChar(8)` para `VarChar(9)` (migration
> `numero-documento-9-digitos`, com backfill de um zero à esquerda); o `documentoFiscalSchema`
> compartilhado exige exatamente 9 dígitos.
>
> **Parceiro na chave do documento:** a chave natural passou a incluir o emitente — `Compras`
> = (`numero`, `modelo`, `serie`, `codForn`); `CompraProduto` replica `codForn` na FK
> composta; `ContasAPagar` = (…, `codFornecedor`, `parcela`); `ContasAReceber` = (…,
> `codCliente`, `parcela`) — migration `chave-documento-com-parceiro`. O parceiro deixou de
> ser editável (vem da URL no `PUT`) e as rotas ganharam o segmento correspondente
> (`/api/compras/:numero/:modelo/:serie/:codForn`, `/api/contas-pagamento/:numero/:modelo/:serie/:codFornecedor/:parcela`,
> idem `contas-receber` com `:codCliente`). `GET .../validar` valida a chave **completa**
> (inclusive `parcela` nas contas — antes só o documento, o que impedia cadastrar a 2ª
> parcela). No Frontend, o fornecedor/cliente fica ao lado de "Validar chave" e é travado
> depois de validado. `ValidarDocumentoFiscalInexistente` virou genérico na chave.
>
> **Lote 2B concluído:** Veículos, Fornecedores, Clientes e Transportadoras com CRUDs em
> 4 camadas, testes TDD (service unitário, repository rollback, routes supertest), soft delete,
> HasDependents multi-tabela e telas frontend (tabela + modal, selects de Cidades/Estados/Veículos
> carregados via API).
>
> **Lote 3 (Fase 3) concluído:** Condições de Pagamento, Formas de Pagamento e Parcelas com
> CRUDs em 4 camadas, testes TDD e telas frontend. Parcelas gerenciadas de forma embutida e
> atômica dentro do formulário de condição (reconciliação no `UpdateCondicao` via `WithTransaction`).
> **Regras de negócio do parcelamento** implementadas no Zod (`superRefine`): ao menos 1 parcela
> por condição (RN003), dias estritamente crescentes/distintos (RN004), à vista = 1 dia / 0 não
> permitido (RN005), soma dos percentuais = 100% (RN006). Frontend exibe total ao vivo e bloqueia
> "Salvar" enquanto o total ≠ 100% ou não há parcelas.
>
> **Regras de imutabilidade na edição (RN004/RN007/RN008):** `estoque`, `custoProd` e
> `custoMedioProd` de Produtos, os custos de Condição de Pagamento (`juroCondPag`, `multaCondPag`, `descontoCondPag`)
> e o `prazoCompensacao` de Forma de Pagamento são definidos no cadastro e **não podem ser
> editados** — backend omite esses campos do schema de update; frontend exibe os campos travados
> (`disabled`/`readOnly`) na edição. Ver
> [docs/ref/campos-imutaveis-e-cadastro-vs-edicao.md](docs/ref/campos-imutaveis-e-cadastro-vs-edicao.md).
>
> **Fase 3B — backend de Contas a Pagar (RF11) e Contas a Receber (RF12) concluído:** CRUDs em
> 4 camadas com testes TDD para as duas entidades; chave primária natural composta (`numero`,
> `modelo`, `serie`, `parcela`), como em `Compras`; `RegistrarBaixa`/`Cancelar` são operações
> dedicadas (não passam pelo `Update`), com RN de bloqueio (não baixar conta cancelada, não
> cancelar conta já baixada). Frontend (T-115A) também concluído.
>
> **Endurecimento de validação (campos obrigatórios e formato):** vários campos que eram
> opcionais viraram `NOT NULL` — `tipoPessoa`/`cepCl`/`foneCl`/`codCondDePag` (Clientes — a condição
> em migration própria, `cliente-condicao-pagamento-obrigatoria`, com backfill para "À VISTA"), `modeloVeiculo`/
> `marca`/`codAntt` (Veículos), `tipoPessoa`/`cpfCnpjTransp`/`inscEstTranspSubTrib` (Transportadoras),
> `tipoPessoa`/`cepForn`/`foneForn`/`cpfCnpjForn`/`inscEstSubTrib` (Fornecedores), `undProduto`
> (Produtos — `pesoBruto`/`pesoLiq` voltaram a ser anuláveis, ver nota "Produtos com campos
> opcionais"), `ddd` (Cidades), `ddi`/`moeda` (Países), `prazoCompensacao`
> (Forma de Pagamento) — com migration de backfill para dados pré-existentes. `juroCondPag`/
> `multaCondPag`/`descontoCondPag` continuam obrigatórios no Zod (o Backend só valida
> presença/formato); o Frontend é quem preenche com 0.00 quando o usuário deixa em branco.
> CEP e CPF/CNPJ passaram a exigir tamanho exato (8 e 11-ou-14 dígitos); telefone valida
> 10–15 dígitos puros (sem `+`), consistente com o princípio de
> [dados sem máscara no banco](docs/06-modelo-de-dados.md#princípios-de-modelagem). Corrigido
> também um typo de campo (`codFormaDepag` → `codFormaDePag`) em Contas a Pagar que impedia
> qualquer requisição correta de ser aceita.
>
> **Fase OS — Lote OS-A concluído (backend + frontend):** CRUD de Ordem de Serviço (abertura,
> consulta, diagnóstico) em 4 camadas com testes TDD. **A migration que criou o schema da
> Fase OS (`add-ordem-de-servico-tables`) já havia sido aplicada ao banco antes desta
> documentação** — o modelo original em `docs/05` (`codOS`, `status`, `valorTotal`, peças
> via `Produtos`) foi descartado e a documentação reescrita para refletir o schema real
> (`Aparelhos`, `Equipamentos`, `Procedimentos`, `OrdemDeServicos`, chave natural `numOdS`);
> ver nota de revisão em
> [docs/05 §8](docs/05-modelo-de-dominio.md#8-atendimento-ordem-de-serviço). A única
> correção sobre essa migration foi uma migration adicional
> (`ajustar-procedimentos-checklist-ods`) que move `posicao`/`checagem`/`obsProcedimento`/
> `dthFim` de `Procedimentos` para a nova associativa `ProcedimentosOdS` — um único
> `codProcedimento` no cabeçalho da OS não comporta a checklist de múltiplas checagens por
> atendimento. `abrirOS()` cria a OS e, na mesma transação (RNF06), o registro de
> `Aparelhos` daquela unidade (a ficha de `Equipamentos` passou a ser registrada no
> diagnóstico — ver nota "Equipamento no diagnóstico" mais abaixo); `registrarDiagnosticoOS()` é operação
> dedicada que reconcilia a checklist por diferença de conjuntos (mesmo padrão de Condição
> de Pagamento × Parcelas). `Cargos`/`Funcionarios`/`Servicos`/`Pecas`/`ServicosOdS`/
> `OrcamentoPecasOdS`/`SubstituirPecasOdS` já existem no banco (mesma migration original)
> mas ainda sem camada de aplicação — entram no Lote OS-B.
>
> **Frontend do Lote OS-A concluído:** telas de `Procedimentos` (cadastro simples) e
> `Ordens de Serviço` (listagem com filtro por cliente, formulário de abertura com
> Aparelho embutido — o Equipamento passou ao diagnóstico —, modal de diagnóstico dedicado com checklist de
> `ProcedimentosOdS` embutido e reconciliado) — mesmos padrões de UI já estabelecidos
> (`FormModal`/`FormSecao`/`FormCampo`, picker `Consulta` reaproveitado de `ClienteConsulta`,
> reconciliação embutida de `CondicaoPagamentoForm`/`ParcelaForm`).
>
> **Lote OS-B — backend de Execução (serviços e peças) e Aprovação concluído:** CRUDs
> em 4 camadas com testes TDD para `Cargos`, `Funcionarios`, `Servicos` e `Pecas`
> (mesmo padrão dos demais cadastros de apoio). Migration `adicionar-situacao-ordem-de-servico`
> acrescenta `situacao` (máquina de estados: `Aberta` → `Em execução` →
> `Aguardando aprovação` ⇄ `Em execução`, estados finais reservados para o Lote OS-C) —
> `tipoOdS` foi esclarecido na documentação como classificação livre da OS (não status).
> `registrarExecucaoOS()` reconcilia `ServicosOdS`/`OrcamentoPecasOdS` por diferença de
> conjuntos (mesmo padrão de `ProcedimentosOdS`); `aprovarOrcamentoPeca()`/
> `reprovarOrcamentoPeca()` decidem por item (reprovar = soft delete da linha);
> `registrarSubstituicaoPecasOS()` é lançamento manual do técnico, só aceito para peça
> orçada e aprovada, reconciliado pela mesma filosofia de Parcelas × Condição de
> Pagamento.
>
> **Fases de Diagnóstico e Execução reorganizadas (backend + frontend):** por decisão do
> responsável pelo projeto, o orçamento de peças (`OrcamentoPecasOdS`) passou a nascer
> junto do **diagnóstico** — é na inspeção que o técnico identifica o que precisa ser
> trocado e já cota o valor — e as observações técnicas (`obsTecnica`) passaram a ser
> registradas ao fim da **execução**, depois que o trabalho foi concluído (antes era o
> inverso). `registrarDiagnosticoOS()` agora reconcilia `ProcedimentosOdS` **e**
> `OrcamentoPecasOdS`; `registrarExecucaoOS()` reconcilia `ServicosOdS` e atualiza
> `obsTecnica` (schema/service/repository e os 4 arquivos de teste do módulo
> `ordens-servico` foram ajustados). **`DiagnosticoModal`** exibe, nessa ordem,
> equipamento → checklist de procedimentos → histórico de manutenção → orçamento de peças;
> **`ExecucaoModal`** exibe serviços efetuados → peças substituídas (agora com tela
> própria, ligada a `registrarSubstituicaoPecasOS()`, que já existia só no backend) →
> observações técnicas. O registro de serviço efetuado ganhou consulta de técnico
> (`TecnicoConsulta`, em `pages/funcionarios/`) que lista `Funcionarios` filtrados por
> `Cargos.cargo = 'Técnico'` (comparação normalizada, sem acento/maiúsculas) — mesmo
> padrão de `Consultar` + campos somente para verificação já usado em
> `ProcedimentoOdSForm`/`ClienteConsulta`. O técnico escolhido é gravado em
> `ServicosOdS.codFuncionario` (ver nota "Responsável do serviço na execução" abaixo).
>
> **Equipamento no diagnóstico:** a ficha técnica da máquina (`Equipamentos`: SO, socket,
> RAM, placa-mãe, BIOS, armazenamento…) deixou de ser preenchida na abertura e passou a
> ser levantada pelo técnico na **fase de diagnóstico**. Migration
> `equipamento-no-diagnostico` torna `OrdemDeServicos.codEquipamento` anulável;
> `abrirOS()` cria só OS + `Aparelhos` e o `abrirOrdemServicoSchema` não recebe mais
> `equipamento`. `registrarDiagnosticoOS()` aceita `equipamento` **opcional**: ausente, a
> OS segue sem ficha; presente, valida todos os campos (Zod) e, na mesma transação, cria
> a ficha e a vincula (`VincularEquipamento`) na primeira vez ou a atualiza
> (`EquipamentosRepository.Update`) nas seguintes. `FindOrdemServico` devolve
> `equipamento: null` enquanto não houver ficha. Frontend: o bloco foi removido do
> `OrdemServicoForm` e entrou no `DiagnosticoModal` (a mensagem de erro do Zod chega
> pelo campo `equipamento`, já que o `validate` usa só o primeiro segmento do caminho).
>
> **Telas dos catálogos de apoio da OS (T-140):** páginas **Cargos**, **Funcionários**,
> **Serviços** e **Peças** (menu Atendimento) no padrão tabela + modal, com consultas de
> cadastro embutido (`CargoConsulta`, `ServicoConsulta`, `PecaConsulta`). O
> `FuncionarioForm` escolhe cargo e cidade pelo `CampoConsulta`. Nos itens embutidos da OS,
> serviço (`ServicoOdSForm`, na execução) e peça (`OrcamentoPecaOdSForm`, no diagnóstico;
> `SubstituirPecaOdSForm`, na execução) deixaram de ter código e descrição digitados à mão:
> a descrição vem da consulta e o valor unitário do serviço, do catálogo (somente leitura).
>
> **Responsável do serviço na execução:** o serviço do catálogo ficou só com descrição e
> valor — migration `responsavel-do-servico-na-execucao` move `codFuncionario` de `Servicos`
> para `ServicosOdS` (obrigatório, FK para `Funcionarios`; as linhas existentes herdaram o
> responsável do catálogo). Cada item de `PATCH .../execucao` exige `codFuncionario`;
> `RegistrarExecucao` confere que o funcionário existe e tem cargo Técnico (`EhCargoTecnico`,
> comparação sem acento/maiúsculas, mesma regra da `TecnicoConsulta`; senão 400) e grava o
> responsável na criação e na atualização da linha; `ListByOS` devolve também o nome (`funcionario`). O
> `HasDependents` de Funcionários passou a contar `ServicosOdS`. Frontend: `ServicoForm` sem
> responsável; `ExecucaoModal` envia e recarrega o técnico de cada serviço (antes o tirava do
> catálogo) e, como a consulta da OS, mostra a coluna Técnico.
>
> **Aprovação do orçamento de peças (T-141 — Lote OS-B concluído):** a decisão do cliente é
> marcada por **checkbox** na tabela do orçamento do `DiagnosticoModal` e gravada com o
> diagnóstico: cada item de `orcamentoPecas` em `PATCH .../diagnostico` leva `aprovado`
> (ausente = `false`), gravado na criação e na atualização da linha, e a `situacao` é
> recalculada em seguida. Peça já substituída na execução não pode ser desmarcada nem
> retirada do orçamento (409). Abaixo da tabela, no diagnóstico e na consulta da OS, o
> `ResumoOrcamentoPecas` mostra peças pendentes e total aprovado (só com peça orçada). A
> listagem de OS ganhou a coluna **Situação**. Os endpoints `.../orcamento-pecas/:codPeca/
> aprovar|reprovar` continuam no backend, sem uso pela tela. No `ExecucaoModal`, a
> substituição é opcional: o formulário só aparece com peça aprovada, a consulta de peças
> lista só as aprovadas da OS (`PecaConsulta` com `codigosPermitidos`, sem cadastro
> embutido) e a substituição só é enviada se houver algo a reconciliar.
>
> **Fluxo de ações da OS na listagem:** **Diagnóstico** enquanto não houver diagnóstico
> (`dtAtendimento` nula); depois vira **Editar Diagnóstico** — só o checkbox das peças
> pendentes é editável (equipamento, checklist e histórico num `fieldset` desabilitado) — e
> só aparece com peça pendente (`situacao = 'Aguardando aprovação'`) e sem execução;
> **Execução** só depois do primeiro diagnóstico e até a execução ser salva (`dtExecucao`
> preenchida; depois, só pela consulta). `registrarExecucaoOS()` passou a
> preencher `dtExecucao` (primeira vez; método `RegistrarExecucao` do repository, antes
> `AtualizarObsTecnica`) e, com ela preenchida, `registrarDiagnosticoOS()` responde 409 — o
> diagnóstico fica só na consulta. Corrigido no
> `OrcamentoPecasOdSRepository.Create`: orçar de novo uma peça removida (soft delete, chave
> ainda ocupada) dava violação de PK — agora reativa a linha (`ON CONFLICT ... WHERE
> isActive = false`) com o novo valor e a aprovação informada.
>
> **Datas de Contas a Pagar/Receber obrigatórias, com hora e fuso:** `dtEmissao` e
> `dtVencimento` de `ContasAPagar`/`ContasAReceber` eram opcionais e passaram a ser
> `NOT NULL` (migration `contas-datas-obrigatorias`, com backfill a partir de
> `dtCriacao` para os registros pré-existentes). Em seguida, as duas colunas passaram de
> `Timestamp(3)` (sem fuso) para `TimestampTz(3)` (migration `contas-datas-com-timezone`)
> — o valor gravado como "sem fuso" dependia implicitamente do `TimeZone` da sessão para
> ser reinterpretado corretamente; `TimestampTz` grava o instante de forma inequívoca. A
> checagem cruzada no Zod (`superRefine`, mesmo padrão de `validarParcelas` em Condição
> de Pagamento) exige que `dtVencimento` seja **estritamente posterior** a `dtEmissao`
> — datas/horários iguais não são permitidos, mesmo no mesmo dia — não no Frontend, ver
> [docs/ref/validacao-frontend-backend-driven.md](docs/ref/validacao-frontend-backend-driven.md).
> `ContaPagamentoForm`/`ContaReceberForm` usam `<input type="datetime-local">` (data e
> hora, não só data) com `required` e `min` no campo de vencimento amarrado à emissão;
> na criação, a emissão nasce pré-preenchida com a data/hora atual (UTC) e o vencimento
> com o fim do dia de hoje (23:59 UTC) — combinação que já nasce válida.
>
> **Datas de negócio só com dia (`Date`), sem horário nem fuso (supersede, para estas colunas, a
> varredura para `TimestampTz` abaixo):** migration `datas-de-negocio-somente-dia` converteu para
> `DATE` `Compras.dtEmissao`/`dtChegada`, `CompraParcelas.dtVencimento`, `ContasAPagar`/
> `ContasAReceber` (`dtVencimento`, `dtBaixa`) e `NotasFiscaisEletronicas.dhEmiNfe`/`dhSaiNfe`
> (conversão pelo dia UTC já gravado); `dtEntrada` e a auditoria seguem `TimestampTz`. A API
> troca essas datas como texto `AAAA-MM-DD`: o postgres.js devolve `DATE` como string
> (`types.dateOnly` em `lib/db.ts`; o mesmo vale para `dtNascimento`/`dtFundacao`), o kanel
> gera `string` (`customTypeMap`), o Zod usa `CampoDataDia` (`z.iso.date()`, rejeita horário e
> dia inexistente) e as comparações (emissão ≤ hoje, chegada ≥ emissão, vencimentos
> crescentes) são entre strings. `CalcularParcelasCompra` soma `numDias` ao dia da emissão no
> calendário puro. No Frontend o `<input type="date">` vai à API sem conversão
> (`doInputDataParaIso` e os helpers de `datetime-local` foram removidos) e a NF-e passou a usar
> `<input type="date">`. **Não passe `Date` para parâmetros de colunas `DATE`** — o driver o trata
> como `timestamptz` e o dia muda conforme o fuso da sessão.
>
> **Varredura de datas para `TimestampTz` + padrão brasileiro:** todas as colunas de
> data/hora do schema (não só Contas a Pagar/Receber) passaram de `Timestamp(3)` para
> `TimestampTz(3)` — migration `todas-datas-com-timezone`, um `DO` block que converte
> toda coluna `timestamp without time zone` de `information_schema.columns` (exceto
> `pgmigrations`, tabela interna do node-pg-migrate). O Backend continua
> retornando/recebendo ISO 8601 em UTC; o Frontend passou a formatar exibição no padrão
> brasileiro **`dd/mm/aa`** em `formatarData` e `dd/mm/aa HH:mm` em `formatarDataHora` (RNF14); A formatação parte sempre dos componentes UTC da data — nunca do fuso do
> navegador (`Frontend/src/utils/formatters.ts`). Os campos `datetime-local` de
> emissão/vencimento também usam esse truque (dígitos UTC no lugar de dígitos locais,
> via `paraDataHoraInputUtc`/`doInputUtcParaIso`), já que o widget nativo do navegador
> não tem modo UTC — ver [docs/06](docs/06-modelo-de-dados.md#princípios-de-modelagem).
>
> **`numOdS` revisado para inteiro gerado (padrão das demais tabelas):** a migration
> `ordem-de-servico-numods-integer` trocou o `UUID` abaixo por `INTEGER GENERATED BY
> DEFAULT AS IDENTITY` (mesma regra de truncar dependentes, só dado local); o nome da
> coluna segue `numOdS`. API/Frontend passam o número como inteiro (`:numOdS`, cursor
> `after` numérico) e o seed deixou de usar UUIDs fixos (idempotência por cliente +
> defeito). Histórico da etapa anterior (UUID):
>
> **`numOdS` revisado para UID gerado:** por decisão do responsável pelo projeto, a OS
> deixou de usar chave natural informada pelo requisitante (`CHAR(8)`, mesmo padrão de
> `Compras`/`ContasAPagar`/`ContasAReceber`, adotado no Lote OS-A) e passou a usar um UID
> gerado pelo banco (`UUID`, `DEFAULT gen_random_uuid()`) — migration
> `ordem-de-servico-numods-uuid` altera o tipo da coluna em `OrdemDeServicos` e nas
> quatro associativas (`ProcedimentosOdS`, `ServicosOdS`, `OrcamentoPecasOdS`,
> `SubstituirPecasOdS`); como só havia dado de seed/teste em ambiente local, as tabelas
> foram truncadas na migration (nada de produção a preservar). O schema Zod
> (`abrirOrdemServicoSchema`) não recebe mais `numOdS` — o campo de validação de
> comprimento/formato do número da OS foi removido do Backend, e o Frontend não tem
> mais campo de entrada nem o fluxo de "Validar Chave" (`OrdemServicoForm` agora libera
> os demais campos ao selecionar o cliente).
>
> **Dados pessoais de Clientes e Fornecedores:** `tipoPessoa` passou a ser o primeiro campo do
> formulário e define os campos exibidos — física: `apelido`, `dtNascimento`, `genero` (enum
> Postgres `Genero`) e, só em Clientes, `rg` (data de nascimento ao lado do RG); jurídica:
> `nomeFantasia` (novo em Clientes) e `dtFundacao`. Novos também para ambos: `foneFixo` e `email`
> (obrigatório). Migration `clientes-fornecedores-dados-pessoais`; regras condicionais no Zod
> (`shared/validation/dadosPessoais.schema.ts`), colunas nullable no banco.
>
> **Campos de consulta editáveis:** nos formulários, o código do campo de consulta (cidade,
> estado, país, cliente, fornecedor, veículo, condição/forma de pagamento, categoria, técnico,
> cargo, funcionário, serviço, peça)
> pode ser digitado à mão ou escolhido pelo botão "Consultar" (`CampoConsulta` +
> `useCampoConsulta`, em `Frontend/src/components/campoConsulta` e `hooks/campoConsulta.ts`);
> a descrição ao lado continua somente leitura. Ao sair do campo o código é buscado na API
> (preenche a descrição); ao salvar (ou ao "Adicionar", nos itens embutidos de Parcela,
> Categoria do produto e Serviço da OS) a existência é conferida de novo e um código
> inexistente bloqueia o envio com erro no campo (404 → "Código N não encontrado.").
> O técnico digitado também precisa ter cargo Técnico, como na consulta (e o Backend confere
> de novo ao registrar a execução).
>
> **Fase 4 — Compras (prioridade sobre o restante da Fase OS), Lotes C-0 a C-4 concluídos:**
> plano em lotes C-0 a C-5 no [roadmap](docs/09-roadmap.md#fase-4--compras-e-nf-e--prioridade-sobre-a-fase-os).
> **C-0 (Produtos corrigido):** o "Custo inicial" do cadastro ganhou coluna própria
> (`custoProd`) e deixou de definir `custoMedioProd`, que nasce 0 e só as compras lançadas
> calculam; nova coluna `precoVenda` (obrigatória, editável); `saldoProd` removida
> (duplicava `estoque`) — migration `produtos-custo-preco-venda`. **C-1:** migration
> `compras-itens-situacao` (`Compras.situacao` `aberto`|`lançado`, `vlrTotal` decimal,
> `dtEmissao`/`dtChegada` obrigatórias; `CompraProduto` com `quantidade`/`valorUnitario`/
> `desconto`/`percentualRateio`/`valorRateio`) e módulo `compras` (`GET` lista com filtros
> `codForn`/`situacao` e cursor sobre a chave natural, `/validar` — RN007, detalhe com
> itens), com testes TDD. Decisões: lançar a
> compra movimenta estoque/custo médio e (decisão posterior — ver nota "Contas a Pagar geradas pela compra") gera as Contas a Pagar; `vlrTotal` = total
> dos produtos + frete + seguro + despesas (sem encargos da condição); reautenticação do
> cancelamento é só um popup no Frontend até o EP-10.
>
> **C-2/C-3 (backend):** `POST`/`PUT` só de compra em aberto (itens reconciliados por
> diferença de conjuntos), `DELETE` só em aberto (soft delete, RN008), `PATCH .../lancar`
> (aberto → lançado, estoque + custo médio ponderado + `dtEntrada`, numa transação) e
> `PATCH .../cancelar` (só lançada; estorna estoque/custo, 409 se o estoque não comportar).
> **Todo cálculo da compra é feito no Backend, em TypeScript** (`compras/compras.calculo.ts`:
> rateio pelos maiores restos, custo unitário, totais, entrada/estorno de estoque) — nunca
> no SQL nem no Frontend: o repository só lê o produto com `FOR UPDATE` e grava valores
> prontos; o formulário pede a prévia a `POST /api/compras/calculo`. `HasDependents` de
> Produtos continua contando qualquer `CompraProduto` (proteção com soft delete) e o
> `precoVenda` segue o bloqueio da RN004 transversal. **C-4 (frontend):** página Compras,
> `CompraForm` (modos novo/editar/consulta/excluir/cancelar, campos na ordem das RNs),
> `CompraItemForm`, consultas de Produto/Transportadora no padrão de `ClienteConsulta`
> (com botão de cadastro embutido; o genérico `consultaSelecao` foi removido) e `components/confirmarSenha` (popup só visual até o EP-10).
>
> **Compra sem estado "aberto" (lançamento direto):** a regra do rascunho (RN013/RN008) foi
> removida — migration `compras-sem-estado-aberto` apaga rascunhos pré-existentes, **remove
> `Compras.situacao`** e torna `dtEntrada` obrigatória. `POST /api/compras` agora já lança
> (cabeçalho, itens, parcelas e entrada em estoque/custo médio numa só transação); `PUT`,
> `DELETE` e `PATCH .../lancar` e os métodos correspondentes de service/repository foram
> removidos, restando só `cancelar` (com estorno). No Frontend, o botão **Lançar compra** do
> `CompraForm` substitui o "Salvar" (com confirmação), e a listagem perdeu o filtro de
> situação e as ações Editar/Lançar/Excluir (modos `editar`/`excluir` removidos).
>
> **Contas a Pagar/Receber nascem já baixadas (sem estado "em aberto") — para Contas a Pagar, superado pela nota "Contas a Pagar geradas pela compra":** migration
> `contas-nascem-baixadas` torna `valorBaixa`/`dtBaixa` (e `dtPagamento`, em Receber)
> `NOT NULL`, com backfill das contas ainda abertas. `POST` exige os campos de baixa; `PUT`,
> `DELETE` e `PATCH .../baixa` (e os métodos de service/repository) foram removidos — restam
> consultar, `calcular`, `validar`, criar e `cancelar` (agora permitido também para conta
> baixada; 409 se já cancelada). No Frontend, o botão **Lançar conta** substitui o "Salvar"
> (valor da baixa em branco = `vlrTotal`), a listagem só tem Consultar/Cancelar e os modais
> `RegistrarBaixaModal`/`RegistrarPagamentoModal` foram excluídos.
>
> **Cancelamento desativa o registro:** `Cancelar` de Compras, Contas a Pagar e Contas a
> Receber grava `isActive = false` (além da justificativa) e essas consultas **não filtram
> `isActive`**, então a cancelada continua visível (listagem com Status Inativo e botão
> Consultar; o botão Cancelar some). Cancelar uma já cancelada → 409.
>
> **Conta a pagar só é excluída pela compra cancelada:** `PATCH /api/contas-pagamento/.../cancelar`
> (controller, `CancelarConta` do service e `cancelarContaPagarSchema`) foi removido, e a
> página de Contas a Pagar perdeu o botão/modo **Cancelar** (listagem só com Consultar).
> `ComprasService.CancelarCompra`, depois de desativar a compra e na mesma transação, chama
> `ContasPagamentoService.CancelarContasDaCompra`, que **valida que a compra relacionada
> está desativada** (`isActive = false`, 409 se ativa), lista as contas ativas do documento
> (`ListAtivasPorDocumento`, `FOR UPDATE`) e cancela cada uma com `Cancelar` pela **chave
> primária completa** (`numero`, `modelo`, `serie`, `codFornecedor`, `parcela`) — SQL de
> exclusão de conta a pagar/NF-e nunca filtra por parte da chave. Contas a Receber não mudou.
>
> **Parcelas com número manual (chave composta):** `Parcelas.codParcela` (identity) virou
> `numParcela`, informado **manualmente** por condição, sem geração automática; a PK passou a ser
> (`codCondDePag`, `numParcela`) — migration `parcelas-numero-manual` (backfill renumera por
> condição). O número só não pode repetir na condição (sem exigência de ordem de registro); os
> `numDias` é que devem crescer com o número da parcela (Zod no conjunto embutido; service no
> `POST/PUT /api/parcelas`). Reutilizar o número de uma parcela removida a reativa. Rotas avulsas:
> `/api/parcelas/:codCondDePag/:numParcela`. **Frontend ajustado:** `ParcelaForm` ganhou o campo
> "Nº da parcela" (manual, bloqueia número já existente na lista), `CondicaoPagamentoForm`
> envia `numParcela` e `services/parcelas.ts` usa a rota composta.
>
> **Lote C-4B — requisitos RN019–RN023 de Compras e RNF14 concluídos:** migration
> `compras-unidade-e-parcelas` (`CompraProduto.unidade` com backfill do cadastro do produto e
> nova tabela `CompraParcelas`, chave composta com a compra, remoção física na reconciliação).
> **RN019/RN021:** no `CompraForm`, o documento fiscal (chave, fornecedor, transportadora, datas)
> bloqueia com o 1º produto; as despesas ficam depois da tabela de produtos (RN009/RN010/RN017
> removidas da documentação). Com parcelas geradas, documento, produtos, despesas e condição de
> pagamento bloqueiam e só as datas de emissão/chegada são liberadas; voltar exige "Descartar parcelas" (confirmação). **RN020:** campo
> Unidade no `CompraItemForm`, pré-preenchido com `undProduto` e gravado só no item.
> **RN022/RN023:** `POST /api/compras/parcelas` (`CalcularParcelasCompra`, em
> `compras.calculo.ts`) gera as parcelas pela condição escolhida; `CompraParcelas.tsx` permite
> ajustar valor/vencimento/forma e adicionar/remover linhas só na compra; `POST`/`PUT` exigem
> ≥ 1 parcela, vencimentos crescentes e posteriores à emissão (Zod) e soma = `vlrTotal` (total a prazo quando há juro)
> (service, 400). Detalhe/`PUT` da compra devolvem `parcelas`. Lançar passa a gerar uma
> Conta a Pagar por parcela (nota "Contas a Pagar geradas pela compra"). Regra de cálculo definida (docs/05, RN011/RN012 em docs/07, docs/09):
> líquido = (valor unitário − desconto) × quantidade; total dos produtos = Σ líquidos;
> `vlrTotal` = total dos produtos + frete + seguro + despesas; rateio do item = (líquido ÷
> total dos produtos) × (frete + seguro + despesas); custo unitário = (líquido + rateio) ÷
> quantidade; custo médio = (saldo × custo + qtd × custo unit.) ÷ (saldo + qtd). A
> regra está implementada em `CalcularCompra` (rateio e percentual repartidos pelo método dos
> maiores restos; custo unitário com 6 casas); as parcelas fecham no `vlrTotal` que o Backend
> calcula — cada uma é `vlrTotal × percentual` arredondado ao centavo e a diferença de
> centavos fica na **última** (`CalcularParcelasCompra`), para que parcelas de mesmo
> percentual saiam sempre iguais (os maiores restos desempatavam pelo índice e davam o
> centavo só à 1ª).
>
> **Valores calculados não são persistidos (3FN):** migration `remover-campos-calculados-compras`
> removeu `Compras.vlrTotal` e `CompraProduto.percentualRateio`/`valorRateio`/`custoMedioProduto`.
> O Backend os calcula a cada leitura (`ComprasService`, via `CalcularCompra`) e só os devolve
> ao Frontend — o contrato da API não mudou. `Produtos.custoMedioProd` e `valorBaixa` das
> contas foram mantidos por decisão do responsável (estado de movimentação / valor pago real).
> Migration `remover-classificacoes-compra` também eliminou a tabela `ClassificacoesCompra`.
>
> **Lote C-5 — NF-e de entrada da compra concluído (T-083, T-090–T-092):** a NF-e tem
> **as mesmas chaves da compra como chave primária** — (`modelo`, `numero`, `serie`,
> `codFornecedor`), que é também FK composta para `Compras` (migrations
> `nfe-entrada-da-compra` e `nfe-chave-da-compra`; o `codNfe` gerado foi removido).
> `ProdutoNfe` (+ `codProduto`) e `VeiculoNfe` (+ `codVeiculo`; `codForn` virou
> `codFornecedor`) herdam a chave composta. Consequência: **no máximo uma NF-e por compra,
> inclusive cancelada** — depois de cancelada a nota não se gera outra (409); a compra pode
> então ser cancelada. Tabelas normalizadas: o cabeçalho não tem campos de item, veículo,
> transportadora nem documentos do emitente (vêm da compra/fornecedor), e `ProdutoNfe` não
> guarda valores calculados. Módulo `notas-fiscais` (`GET` lista com cursor sobre a chave,
> `GET /:numero/:modelo/:serie/:codFornecedor`, `POST /calculo`, `POST` gera,
> `PATCH .../cancelar`): itens = os da compra (quantidade/valor/desconto copiados) com CFOP
> de entrada, CSOSN e alíquotas informados; chave de acesso com DV módulo 11 e
> modelo/série/número da compra. Impostos e totais calculados no Backend
> (`notasFiscais.calculo.ts`). A compra expõe `situacaoNotaFiscal` (`'Gerada'`/
> `'Cancelada'`/`null`) e **não pode ser cancelada** com nota gerada (409). Frontend:
> **Gerar NF-e**/**Consultar NF-e** na listagem de Compras, página **Notas Fiscais** e
> `NotasEntrada` (antigo `NotaFiscalForm`). Corrigido no `errorHandler` o nome da constraint do postgres.js
> (`constraint_name`). Pendentes do EP-09: fluxos por ator/vínculo de veículo (T-093) e
> emissão SEFAZ (T-094).
>
> **NF-e gerada com o lançamento da compra (supersede, no C-5, a geração manual, a prévia de
> impostos e o cancelamento avulso da nota):** `POST /api/compras` gera a NF-e na mesma
> transação (`NotasFiscaisService.GerarNotaDaCompra`) — datas = emissão/chegada da compra,
> itens copiados de `CompraProduto`, e **Frete por conta** (obrigatório) e **Informações
> complementares** vindos do formulário da nova compra (`camposNotaDaCompra`; não são
> colunas de `Compras`). Migration `nfe-gerada-com-a-compra` remove `chaveAcessoNfe` e a
> tributação de `ProdutoNfe` (CFOP, CSOSN, alíquotas — sem ICMS/IPI; total da nota = `vlrTotal`
> da compra) e gera a nota das compras antigas sem nota. A compra é consultada **só pela
> nota**: `GET /api/compras/:numero/:modelo/:serie/:codForn` está **comentado** (rota,
> controller e `comprasService.obter`), e `GET /api/notas-fiscais/:id` passou a trazer
> condição de pagamento e parcelas. O módulo `notas-fiscais` só tem consultas (sem `POST /`,
> `POST /calculo` nem `PATCH .../cancelar`). Listagem de Compras: só **Consultar** (abre o
> `NotaFiscalForm`) e **Cancelar** (o mesmo form em modo de cancelamento); cancelar a compra
> é soft delete que cancela junto as contas a pagar e a nota
> (`NotasFiscaisService.CancelarNotaDaCompra`) e é recusado (409) se alguma parcela já foi
> paga — não é mais preciso cancelar a nota antes. A página Notas Fiscais só consulta.
>
> **Custos do produto com 6 casas decimais:** migration `custos-produto-6-casas` alargou
> `Produtos.custoProd`/`custoMedioProd` de `DECIMAL(10,2)` para `DECIMAL(16,6)`. O custo unitário do
> item da compra, a média ponderada e o estorno (`compras.calculo.ts`) são calculados em
> BigInt (micro-reais) com um único arredondamento no resultado; o Frontend exibe até 6 casas
> (mínimo 2) via `formatarCusto` e o campo "Custo inicial" aceita `step` de 0,000001.
>
> **Contas a Pagar geradas pela compra (implementado):**
> lançar uma compra deve gerar, na mesma transação (RNF06), **uma conta a pagar por parcela**
> (`CompraParcelas`), já preenchida e **em aberto** — herda `numero`/`modelo`/`serie`/
> `codFornecedor` da compra e `parcela`, `codFormaDePag`, `dtVencimento` da parcela (e `valor` = amortização da parcela);
> `desconto`/`multa` = 0, `juro` = juro da parcela (ver "Juros do parcelamento"); `dtBaixa` nulo
> (`valorBaixa` guarda o total até a baixa). A conta **não é criada pelo
> usuário nem a partir de outra conta** (sem `POST` nem botão de cadastro): o responsável
> financeiro só **consulta** e **registra a baixa** (`PATCH .../baixa`; `valorBaixa` em branco =
> `vlrTotal`). A geração exige que a compra esteja efetivamente lançada (existente e ativa).
> A exclusão continua só pelo `cancelarCompra()`. Supersede, para Contas a Pagar, as notas
> "nascem já baixadas" e "não gera Contas a Pagar" acima; **Contas a Receber não mudou**.
> Geração em `ContasPagamentoService.CreatePagamentosPorCompra`.
>
> **Multa e desconto na baixa de Contas a Pagar:** `BaixarConta` calcula no Backend, pela
> `dtBaixa` × `dtVencimento`, a multa (depois do vencimento) ou o desconto (antes; no dia,
> nenhum) com os percentuais `multaCondPag`/`descontoCondPag` da condição da compra do mesmo
> documento (`CalcularEncargosBaixa` em `shared/conta/contaTotal.ts`) e grava `multa`,
> `desconto` e `valorBaixa` com a data. `juroCondPag` é do parcelamento: não é reaplicado na baixa, pois já está no `juro` da conta
> (ver nota "Juros do parcelamento"); multa/desconto incidem sobre a amortização (`valor`).
> `POST .../baixar/previa` alimenta o campo **Diferença na baixa** do `ContaPagamentoForm`.
> Contas a Receber fica para depois da operação de Vendas.
>
> **Juros do parcelamento (Tabela Price ponderada):** `CalcularParcelasCompra` recebe o
> `juroCondPag` (taxa por parcela, expoente = posição pelo `numParcela`): o `vlrTotal` é o
> valor presente, o total a prazo é repartido pelos percentuais da condição (TIR = juro) e a
> última parcela fecha o total a prazo arredondado (1.000,00 em 4×25% a 2% = 262,62 × 3 +
> 262,64). Sem juro o cálculo é o anterior. `POST /api/compras/parcelas` devolve `juros` e
> `totalAPrazo`; no lançamento a soma das parcelas deve fechar no total a prazo (com juro > 0
> a condição precisa ter `Parcelas`). `vlrTotal` e NF-e seguem sem juros. Cada conta a pagar
> nasce com `valor` = amortização e `juro` = juro da parcela (`DecomporParcelasPrice`);
> parcela menor que o juro do período não amortiza (o restante é capitalizado) e nenhum
> valor fica negativo. Sem migration.
>
> **Produtos com campos opcionais:** `custoProd`, `estoque`, `precoVenda`, `pesoBruto` e
> `pesoLiq` passaram a ser anuláveis (migration `produtos-campos-opcionais`; supersede o
> "`precoVenda` obrigatória" do C-0 e os pesos `NOT NULL` do endurecimento de validação).
> No Zod são `.nullish()` — ausente/`null` = "não informado", gravado como `NULL` pelo
> repository; quando informados mantêm as regras de formato. Os `DEFAULT 0` de `estoque`/
> `custoProd` continuam no banco (só valem para inserções que omitem a coluna). Em
> `compras.calculo.ts`, `estoque`/`custoProd` nulos valem 0 na entrada/estorno.
>
> **Listagens com a descrição das FKs (DTO enriquecido com JOIN):** o `List` de Estados,
> Cidades, Veículos, Clientes, Fornecedores, Transportadoras, Funcionários, Ordens de Serviço,
> Contas a Pagar/Receber e Compras faz `LEFT JOIN` com as tabelas pai e devolve nome/descrição
> ao lado de cada código (`pais`, `estado`, `cidade`, `cargo`, `condicaoPagamento`,
> `placaVeiculo`, `cliente`, `nomeAparelho`, `fornecedor`, `formaDePag`, `transportadora`) — tipos `XListagem` no
> repository e nos services do Frontend; as tabelas (e os pickers de Estado/Cidade/Veículo)
> ganharam a coluna ao lado do código, coberta pela busca e ordenação. Ver
> [docs/02](docs/02-arquitetura.md#acesso-a-dados-postgresjs).
>
> **Consulta da OS (frontend):** a listagem de Ordens de Serviço tem a ação **Consultar**
> (`OrdemServicoConsulta`), que mostra o formulário completo da ordem com todos os campos
> bloqueados, a partir de `GET /api/ordens-servico/:numOdS`.
>
> **Contas a Receber geradas pela origem (T-143):** sem `POST` nem cancelamento avulso; a conta
> nasce em aberto (migration `contas-a-receber-em-aberto`) e só recebe a baixa. Supersede, para
> Contas a Receber, a nota "nascem já baixadas". Geração, cancelamento pela origem e
> multa/desconto pela condição da origem chegam com a primeira origem (Vendas).
>
> **NF-e de entrada renomeada (T-150):** `NotasFiscaisEletronicas`/`ProdutoNfe`/`VeiculoNfe` agora
> são `NFeEntradas`/`ProdutoNfeEntradas`/`VeiculoNfeEntradas` (migration `renomear-nfe-entrada`);
> as notas anteriores deste arquivo usam os nomes antigos. Módulo e rotas não mudaram.
>
> **Vendas (T-151/T-152):** módulo `vendas` (`GET` lista e chave; `POST /calculo`, `/parcelas` e
> lançamento). O número é informado manualmente, como na compra (`GET /validar`; (`modelo`, `serie`, `numero`)
> único entre clientes) e preço/unidade vêm do produto, travados. O lançamento baixa o estoque e
> gera a NF-e de saída (`NFeSaidas`/`ProdutoNfeSaidas`, migration `nfe-saidas`) e as Contas a
> Receber na mesma transação; a baixa delas calcula multa/desconto pela condição da venda.
> O cancelamento (`PATCH .../cancelar`, T-153) desativa venda, nota e contas e devolve o estoque
> (409 se alguma parcela foi recebida). Telas (T-154): páginas Vendas e
> Notas Fiscais com filtro entrada/saída (`GET /api/notas-fiscais/saidas`).
>
> **Faturamento da OS pelas Vendas (Lote OS-C, T-144 a T-146 — supersede a NFS-e e as
> parcelas próprias da OS planejadas na T-142):** a OS é faturada pelo módulo de Vendas em até
> **duas vendas** vinculadas a ela (`Vendas.numOdS`) — **peças** substituídas (NF-e de saída;
> cada peça é vendida como o **produto vinculado** `Pecas.codProduto`, ao preço da OS, baixando
> o estoque) e **serviços** executados (`VendaServico` + **NFS-e** `NFSeSaidas`/
> `ServicoNfseSaidas`); uma venda nunca mistura os dois (`tipo` derivado). Cada venda gera
> suas Contas a Receber com `numOdS`. Migration `faturamento-da-os` (remove `ParcelasOdS` e
> `OrdemDeServicos.codCondDePag`; acrescenta `OrdemDeServicos.justificativaCancelamento`).
> Módulo `faturamento-os` (rotas sob `/api/ordens-servico/:numOdS`: `GET/POST faturamento`,
> `POST faturamento/parcelas`, `PATCH entrega`, `PATCH cancelar`), apoiado em
> `VendasService.Lancar`/`CancelarNaTransacao` (transação recebida). Faturar exige execução
> salva (`Executada`); com todos os grupos faturados a OS fica `Faturada`;
> entrega só de faturada (`Entregue`); cancelar a OS cancela as vendas (409 se entregue ou
> com conta baixada); excluir OS faturada → 409; cancelar à parte a venda de OS faturada a
> devolve a `Executada`. Frontend: **Faturar**/**Entregar**/**Cancelar** na listagem de OS
> (`FaturamentoModal`, `FaturarGrupoForm`, `EntregaModal`, `CancelarOSModal`), produto
> vinculado no `PecaForm`, tipo NFS-e em Notas Fiscais (`NotasServico`), colunas Tipo/OS em
> Vendas e OS em Contas a Receber (`GET /api/contas-receber?numOdS=`).
>
> **Situação `Executada` e checklist padrão (T-147):** salvar a execução passa a OS a
> `Executada` (recusada com peça aguardando aprovação e em OS faturada/entregue/cancelada);
> `Concluída` virou `Faturada` (migration `situacao-executada-e-faturada`, que também ajusta
> as OS já executadas). `abrirOS()` cria a checklist com todos os procedimentos ativos
> (`ProcedimentosRepository.ListAtivos`); excluir procedimento é soft delete mesmo em uso (fica
> nas OS abertas, sai das próximas e não pode ser acrescentado a outra OS), a edição reativa o
> inativo (o `Update` de Procedimentos não filtra `isActive`) e renomear procedimento em uso →
> 409. No `ExecucaoModal`, Enter num campo não salva e salvar sem observações técnicas pede
> confirmação; no faturamento, o botão de cada grupo é **Confirmar** e só aparece com itens.
>
> **Aparelho e ficha do equipamento:** `Aparelhos.modelo`/`garantia` passaram a ser opcionais
> e `Equipamentos.soEq` a ter 20 caracteres (migration `aparelho-opcionais-so-maior`); no Zod
> o texto opcional em branco vira `null` e cada campo obrigatório da ficha tem mensagem em
> português que o cita (antes vinha "Too small…" do Zod). No `DiagnosticoModal`, começada a
> ficha, os obrigatórios ficam `required` e um erro do Backend rola a seção à vista.
>
> **Ajustes de OS, notas e procedimentos (T-148):** entrega só com todas as parcelas das
> vendas da OS baixadas (`ContasReceberRepository.ContarEmAbertoPorOS`, 409); a listagem de OS
> traz `vendaPecas`/`vendaServicos`/`parcelasEmAberto` (botões **Consultar OS**, **Consultar
> NF-e**, **Consultar NFS-e**; **Entregar** só quitada). A página Notas Fiscais junta entrada,
> saída e NFS-e numa tabela (coluna Tipo). `Procedimentos.ordem` (migration `procedimentos-ordem`)
> define a checklist padrão: `ListAtivos` ordena por ela, o novo entra no fim e
> `PUT /api/procedimentos/ordem` grava a sequência; a página Procedimentos virou a lista
> ordenável (mover/salvar, Editar/Excluir) e a OS perdeu a tela de procedimentos
> (`ProcedimentoModal`/`ProcedimentoConsulta` removidos; `PATCH .../procedimentos` segue sem
> tela). O `ProdutoForm` aceita o estoque inicial no cadastro (travado na edição).
>
> **Próximo passo:** Fase OS e Fase 5 (Vendas) concluídas. Restam T-093/T-094 (EP-09) sem
> prioridade e o login (EP-10, decisão adiada). Ver [roadmap](docs/09-roadmap.md) e o
> [backlog](docs/11-backlog.md).

## Fonte de verdade: leia `docs/` primeiro

A especificação arquitetural está em [`docs/`](docs/README.md), separada por escopo.
**Antes de implementar qualquer módulo, consulte os documentos relevantes:**

- Entidades, atributos e operações → [docs/05-modelo-de-dominio.md](docs/05-modelo-de-dominio.md)
- Estilo arquitetural, padrão da API, estratégia de testes, regras → [docs/02-arquitetura.md](docs/02-arquitetura.md)
- Tabelas, PK/FK, normalização → [docs/06-modelo-de-dados.md](docs/06-modelo-de-dados.md)
- O que cada módulo faz e suas regras → [docs/07-casos-de-uso.md](docs/07-casos-de-uso.md)
- Requisitos (RF/RNF) → [docs/04-requisitos.md](docs/04-requisitos.md)
- Ordem de construção → [docs/09-roadmap.md](docs/09-roadmap.md)
- Termos fiscais (CFOP, ICMS, IPI…) → [docs/10-glossario.md](docs/10-glossario.md)
- Princípios de engenharia complementares (o que adotar/dispensar) → [docs/12-principios-de-engenharia.md](docs/12-principios-de-engenharia.md)

Se uma alteração contradisser os `docs/`, **atualize os `docs/` junto** — eles devem
permanecer fiéis ao código.

## Stack

- **Linguagem:** TypeScript (backend e frontend).
- **Backend:** Node.js + Express; acesso a dados com **postgres.js** (driver SQL direto, sem ORM);
  migrations SQL com **node-pg-migrate**; tipos das tabelas gerados pelo **kanel**; validação **Zod v4**.
- **Frontend:** React + Vite; **styled-components** (CSS-in-JS, isolamento por componente); **TanStack Table** (tabelas headless com paginação, ordenação e filtragem); estado via **Context API**; **React Router**; cliente HTTP **axios**.
- **Testes:** **Vitest**.
- **Banco:** PostgreSQL (local: PostgreSQL 16).

Não introduza outras bibliotecas para o que a stack já cobre (ex.: não use Redux —
o estado é Context API; **não introduza ORM nem query builder** — o acesso a dados é SQL
direto via postgres.js; não use TailwindCSS — a estilização é styled-components; não use
AG Grid nem react-table diretamente — é TanStack Table). Detalhes e racional em
[docs/03-stack-tecnologica.md](docs/03-stack-tecnologica.md).

## Estrutura de diretórios

```
/Backend
  /DB                  → migrations SQL, seed
    /migrations        → migrations SQL versionadas (node-pg-migrate)
    seed.ts            → dados iniciais (idempotente, INSERT ... ON CONFLICT)
  /src                 → código-fonte da API
    /lib               → instância compartilhada do cliente postgres.js (`sql`)
    /db                → arquivos relacionados ao postgresql
      /migrations      → migrations feitas com postgre.js
      /types           → tipos das tabelas gerados pelo kanel (introspecção)
    /modules           → um subdiretório por subdomínio de negócio
      /health          → health check (health.routes.ts + health.controller.ts)
      /paises          → (EP-04, a criar)
      ...
    /shared            → utilitários transversais a todos os módulos
      /errors          → AppError (exceção de domínio com status HTTP)
      /middleware      → authMiddleware (stub) e errorHandler (central)
      /transaction     → withTransaction (wrapper de sql.begin)
      /validation      → validate (factory de middleware Zod)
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
    /components        → componentes reutilizáveis (cada um com index.tsx + style.js)
      /button          → exemplo: botão base (index.tsx, style.js)
    /hooks             → hooks React customizados compartilhados entre páginas
    /pages             → páginas por rota (cada uma com index.tsx + style.js)
      /home            → placeholder inicial (index.tsx, style.js)
    /services          → clientes HTTP (axios); um arquivo por domínio de API
      api.tsx          → instância axios configurada com a URL base
    /styles            → estilos globais
      globalStyles.js  → createGlobalStyle (reset e variáveis CSS globais)
    /themes            → tokens de design (cores, tipografia, espaçamentos)
    /utils             → funções utilitárias puras (formatação, validação, máscaras, etc.)
    main.tsx           → ponto de entrada React (monta a árvore e injeta globalStyles)
/docs          → base de conhecimento (NÃO é código; manter sincronizado)
```

Cada subdomínio do [modelo de domínio](docs/05-modelo-de-dominio.md)
(localização, parceiros, produtos, logística, financeiro, compras, fiscal, acesso)
vira um módulo no backend. Ver [docs/02-arquitetura.md](docs/02-arquitetura.md).

## Princípios obrigatórios

1. **POO** — modele o domínio em classes; mantenha regra de negócio nos *services*,
   fora de controllers e do transporte HTTP.
2. **Formas normais (até 3FN)** — relações N:N via tabelas associativas; sem colunas
   redundantes (ver pendências de normalização nos
   [docs de dados](docs/06-modelo-de-dados.md#princípios-de-modelagem)).
3. **REST** — recursos no plural, verbos HTTP semânticos, JSON. Padrão em
   [docs/02-arquitetura.md](docs/02-arquitetura.md#padrão-de-api-rest).
4. **Atomicidade** — compras, notas fiscais e contas rodam em transação com rollback
   via `withTransaction` (wrapper de `sql.begin` do postgres.js) — RNF06.
5. **Autenticação** — todo módulo exige usuário autenticado, exceto login/registro (RN001).
6. **Auditoria** — toda entidade tem `codUser`, `dtCriacao`, `dtEdicao`, `isActive`
   (soft delete); nunca apague registro com dependentes (RN002).
7. **Português** — mensagens de UI/erro, comentários e documentação em português.
8. **TDD** — ao criar ou modificar um *service* de backend, siga o ciclo
   Red → Green → Refactor:
   1. Escreva o teste (Vitest) que descreve o comportamento esperado — ele deve falhar.
   2. Implemente o mínimo de código no *service* para o teste passar.
   3. Refatore sem quebrar o teste.
   Testes de *service* são unitários (mockam o repositório); testes de rota são de
   integração (usam `supertest` contra a instância Express); testes de *repository* são de
   integração contra um banco de teste, cada um em transação revertida (rollback). Não
   avance para o próximo método/rota sem todos os testes anteriores passando.
   Os testes são divididos em duas configs do Vitest: **unitários** (`vitest.config.unit.ts`:
   services, cálculos e utilitários, sem banco) e **de integração** (`vitest.config.integration.ts`:
   `*.repository.test.ts` e `*.routes.test.ts`). O banco de teste é **separado e descartável**
   (`<banco>_test`, criado, migrado e descartado pelo `globalSetup` da config de integração —
   `npm test` nunca toca o banco de dev); os arquivos de integração rodam **em série**
   (`fileParallelism: false`) sobre ele — ver
   [docs/02](docs/02-arquitetura.md#estratégia-de-testes-tdd).
9. **Acesso a dados seguro (postgres.js)** — SQL escrito à mão na camada de repositório:
   valores **sempre** por *tagged template* (`sql\`... ${valor}\``), nunca concatenados
   (defesa SQLi/RNF05); identificadores dinâmicos só por whitelist com `sql(coluna)`;
   "remoção" é soft delete e `Update`/`Delete`/`HasDependents` filtram `isActive = true`, mas
   `List`/`FindById` dos cadastros devolvem também os inativos (o Frontend os ordena ao final das tabelas); paginação por cursor
   sobre `codX` (sem `OFFSET`). Detalhes em
   [docs/02-arquitetura.md](docs/02-arquitetura.md#acesso-a-dados-postgresjs).

## Ordem de implementação (não pule etapas)

Conforme [docs/09-roadmap.md](docs/09-roadmap.md):

1. Banco primeiro (migrations SQL em formas normais via node-pg-migrate), depois **scripts de seed**.
2. **Backend-first por módulo** — ao concluir e testar o backend de um módulo/CRUD,
   construir imediatamente as telas do frontend correspondente antes de avançar para
   o próximo módulo. Não aguardar todo o backend estar pronto para iniciar o frontend.
3. CRUDs em **lotes de três**, começando pelos mais básicos
   (Países → Estados → Cidades, que são pré-requisito dos demais).
4. Dentro de cada CRUD, **consultas (GET/Read) primeiro**; só depois Create/Update/Delete.
5. Login e fluxos completos de compra/venda: **decisão adiada** — não implemente sem
   confirmar com o usuário.

## Convenções de nomenclatura

Os nomes oficiais de entidades/campos estão no
[modelo de domínio](docs/05-modelo-de-dominio.md). O diagrama original tem **erros de
grafia a corrigir na implementação** — use a forma correta:

| No diagrama | Use no código |
|-------------|---------------|
| `Forncedores` | `Fornecedores` |
| `Users.tenha` | `senha` |
| `adicionarProsutoNfe` | `adicionarProdutoNfe` |
| `cfoPfodNfe` | `cfopNfe` (CFOP) |
| `codUSer` | `codUser` |
| `adicionarPrdutoCategoria` | `adicionarProdutoCategoria` |

Identificadores de código (variáveis, funções, classes, métodos, rotas) são escritos em
**inglês**. Mensagens de UI/erro, campos do banco de dados, comentários e documentação permanecem em português.

### Nomes descritivos — proibido abreviar

Nunca use nomes de uma letra ou abreviações crípticas que dificultem a leitura. Dê a cada
variável, parâmetro e função um nome explícito que revele sua intenção (backend **e**
frontend). Exemplos do padrão adotado:

| Não use      | Use                  | Contexto                                   |
|--------------|----------------------|--------------------------------------------|
| `col`        | `columnHelper`       | helper de colunas do TanStack Table        |
| `hg`         | `headerGroup`        | grupo de cabeçalho ao iterar a tabela      |
| `h`          | `header`             | cabeçalho ao iterar                        |
| `r`          | `row`                | linha ao iterar                            |
| `c`          | `cell`               | célula ao iterar                           |
| `i`          | `info`               | contexto da célula (`cell: ( info ) =>`)   |
| `e`          | `evento`             | evento de DOM/React (`onChange`, `submit`) |
| `e` / `err`  | `err`                | erro capturado em `catch` (igual ao `errorHandler`) |
| `d`          | `dados`              | corpo enviado em chamadas de service       |
| `r`          | `resposta`           | resposta HTTP (`.then ( ( resposta ) => resposta.data )`) |
| `fmtData`    | `formatarData`       | função utilitária de formatação            |

Exceções consagradas e já estabelecidas no código: `req`, `res`, `next` (Express), `sql`
(cliente postgres.js), `id`, `repo`, `data` (camada de dados). Não invente novas abreviações
fora dessas.

### Indentação e espaçamento

A formatação de todo o código (backend e frontend) é feita pelo **Prettier**, com a
configuração do [.prettierrc](.prettierrc) na raiz (exceções em `.prettierignore`). Não
formate à mão nem alinhe colunas manualmente: rode `npm run format` em `/Backend` ou
`/Frontend` após alterar o código (`npm run format:check` só confere).

## Camada de dados — postgres.js + node-pg-migrate + kanel

Sem ORM. A configuração da conexão e das ferramentas:
- **Conexão:** `DATABASE_URL` no `.env` (lido com `dotenv`). O cliente único `sql` vive em
  `Backend/src/lib/db.ts` (`postgres(process.env.DATABASE_URL, { ...opções })`), com pool
  enxuto, `idle_timeout`, `connect_timeout` e `statement_timeout` (apoia RNF02 ≤ 2s). O
  `server.ts` chama `sql.end()` no `SIGTERM`/`SIGINT` (shutdown gracioso).
- **Schema/migrations:** SQL versionado em `Backend/src/db/migrations/` via **node-pg-migrate**
  (`up`/`down`). É a **fonte de verdade** do banco (não há mais `schema.prisma`). Identificadores
  são *PascalCase entre aspas* (`"Paises"`, `"codPais"`), então o SQL precisa citá-los; o
  `dtEdicao` tem `DEFAULT CURRENT_TIMESTAMP` (não há mais `@updatedAt`).
- **Tipos:** **kanel** introspecta o banco e gera as interfaces TS das tabelas em
  `Backend/src/db/types/` — rode `npm run types:gen` após cada migration.
- **Transações:** `withTransaction(fn)` (`src/shared/transaction/withTransaction.ts`) envolve
  `sql.begin`; use-o em operações multi-tabela (compras, NF-e, contas) — RNF06.
- **Erros do Postgres:** o `errorHandler` mapeia códigos (`23505` unique, `23503` FK/RN002)
  para `AppError` com mensagem em português.
- **Banco local:** PostgreSQL 16 instalado via Homebrew, iniciado com
  `brew services start postgresql@16`. O banco `si_joao_bail_2026` já foi criado.

## Comandos

```bash
# Backend (em /Backend)
npm run dev            # sobe a API com tsx watch (hot-reload)
npm run build          # compila TypeScript → dist/
npm run typecheck      # npx tsc --noEmit (sem emitir arquivos)
npm test               # unitários e depois integração (run único)
npm run test:unit      # Vitest — vitest.config.unit.ts (sem banco, rápido)
npm run test:int       # Vitest — vitest.config.integration.ts (banco de teste, arquivos em série)
npm run test:unit:watch  # unitários em modo watch
npm run test:int:watch   # integração em modo watch
npm run lint           # ESLint em src/
npm run format         # Prettier (grava)
npm run format:check   # Prettier (só confere)
npm run migrate:up     # node-pg-migrate up (aplica migrations SQL)
npm run migrate:down   # node-pg-migrate down (reverte a última migration)
npm run migrate:drop   # node-pg-migrate down 0 (reverte todas as migrations)
npm run migrate:create # cria uma nova migration SQL
npm run types:gen      # kanel — regenera os tipos das tabelas após migrations
npm run seed           # tsx src/db/seed.ts (idempotente)

# Frontend (em /Frontend — EP-11, ainda não inicializado)
npm run dev            # Vite dev server
npm run format         # Prettier (grava)
npm test               # Vitest
```

## Relatório LaTeX (`docs/relatorio/`)

O relatório acadêmico do sistema é escrito em LaTeX e compilado com **latexmk**
(config em `docs/relatorio/latexmkrc`, saída em `docs/relatorio/build/`).

> **`docs/relatorio/` e `docs/ref/` são inteiramente locais — fora do controle de versão.**
> O `.gitignore` ignora as duas pastas por completo (`docs/ref`, `docs/relatorio`): nada
> dentro delas (fontes `.tex`/`.puml`/`.mmd`, PNGs em `img/`, nem o `main.pdf` compilado)
> vai para commit. A entrega do relatório acadêmico é feita por fora deste repositório
> (ex.: anexo separado na entrega do trabalho), não via git. Ver
> [Ao concluir uma tarefa](#ao-concluir-uma-tarefa) — tarefas de código (Backend/Frontend)
> não são afetadas por essa regra.

### Estrutura

```
docs/relatorio/
  main.tex                    → documento raiz; encadeia as seções via \input{sections/NN-...}
  sections/                   → uma seção por arquivo (01-introducao, 03-der-diagrama-classes,
                                 07-diagramas-sequencia, ...); a ordem no PDF é dada pela ordem
                                 dos \input em main.tex, não pelo número no nome do arquivo
  diagramas/
    casos-uso/*.puml          → fontes PlantUML dos diagramas de caso de uso (um por módulo)
    sequencia/*.mmd           → fontes Mermaid (sequenceDiagram) dos diagramas de sequência
    classes/NN-dominio.mmd    → fontes Mermaid (classDiagram) do diagrama de classes/DER,
                                 particionadas por subdomínio (localizacao, parceiros-negocio,
                                 produtos-catalogo, logistica-veiculos, financeiro, compras,
                                 fiscal, acesso-usuarios, recursos-humanos, catalogo-extensoes,
                                 atendimento-os, vendas); cada arquivo traz as classes do próprio
                                 subdomínio e, quando há relacionamento cruzado, uma classe-stub
                                 (só o nome, sem atributos) da entidade externa referenciada,
                                 indicando entre parênteses o subdomínio de origem
  diagrama-classes-kaneko.mmd → fonte Mermaid (classDiagram) do diagrama de classes/DER
                                 completo (todos os subdomínios num arquivo só); mantida como
                                 referência única do modelo completo, mas não é renderizada
                                 diretamente no relatório — as partições em diagramas/classes/
                                 são a fonte usada nas figuras (ver princípio abaixo). Ao alterar
                                 entidades/relacionamentos, atualize os dois: o arquivo completo
                                 e a(s) partição(ões) correspondente(s)
  img/                        → PNGs já renderizados, referenciados via \includegraphics
                                 (uc-*.png ← .puml de casos-uso; seq-*.png ← .mmd de sequência;
                                 diagrama-classes-<dominio>.png ← diagramas/classes/*.mmd;
                                 proto-*.png ← protótipos de tela, sem fonte de diagrama)
  modelo/                     → PDFs de referência/gabarito fornecidos para o trabalho (não fazem
                                 parte do relatório final, não são gerados nem editados por nós)
  build/                      → saída do latexmk (nada aqui vai para o commit — ver
                                 "docs/relatorio/ e docs/ref/ são inteiramente locais" acima)
  scripts/
    gerarDiagramaMermaid.ts   → gera diagrama-classes-kaneko.mmd (fonte única ENTIDADES/
                                 RELACIONAMENTOS) e docs/13-diagrama-mermaid.md; script TS sem
                                 dependências além do Node (`node:fs`, `node:path`, `node:url`),
                                 roda isolado do Backend — ver comando abaixo
```

### Ferramentas de diagrama

- **PlantUML** — diagramas de caso de uso (`diagramas/casos-uso/*.puml`, sintaxe
  `@startuml ... actor / rectangle / usecase ... @enduml`). Renderize num editor/CLI PlantUML
  e salve o PNG em `img/uc-<modulo>.png`.
- **Mermaid** — diagrama de classes/DER (`classDiagram`) e diagramas de sequência
  (`sequenceDiagram`). Duas formas de renderizar:
  - **Mermaid Live Editor** (colar o `.mmd`, exportar PNG) — sem dependências locais.
  - **mermaid-cli**, sem instalar globalmente:
    `npx -y @mermaid-js/mermaid-cli -i diagramas/sequencia/<nome>.mmd -o img/seq-<nome>.png -s 3 -b white`
    (rodar a partir de `docs/relatorio/`; `-s 3` dá resolução alta, `-b white` evita fundo
    transparente no PDF). Evite `<br/>` dentro de `Note` em `sequenceDiagram` — o parser do
    mermaid-cli quebra nisso; use texto corrido.
- Não existe passo de build automático que renderize `.puml`/`.mmd` para PNG — o PNG é gerado
  manualmente e fica junto da fonte em `img/` (ambos locais, não versionados — ver acima).
- **`scripts/gerarDiagramaMermaid.ts`** — gera o diagrama de classes Mermaid (fonte única
  `ENTIDADES`/`RELACIONAMENTOS`) a partir do schema/roadmap, escrevendo
  `img/diagrama-mermaid.mmd` e `docs/13-diagrama-mermaid.md`. Vive em `docs/relatorio/` (não em
  `Backend/`) porque só serve ao relatório; não importa nada do Backend, então roda isolado via
  `npx`, sem precisar de `npm install` nem do `node_modules` do Backend:
  `cd docs/relatorio && npx -y tsx scripts/gerarDiagramaMermaid.ts`. Ao mudar schema/módulos
  implementados ou o roadmap, atualize as constantes `ENTIDADES`/`RELACIONAMENTOS` no script e
  rode-o de novo antes de re-renderizar as partições em `diagramas/classes/*.mmd`.
- Diagramas de classe/DER com muitas entidades (30+) não cabem legíveis num único diagrama
  Mermaid com layout automático — por isso o diagrama de classes é particionado por subdomínio em
  `diagramas/classes/*.mmd` (ver estrutura acima), em vez de forçar tudo numa imagem só. Ao
  renderizar cada partição, para subdomínios com poucas classes e muitos atributos (diagrama
  cresce mais em altura que em largura) adicione `direction LR` logo após `classDiagram` no
  `.mmd` — deixa o layout mais largo que alto e evita estourar a altura da página no LaTeX.

### Referências usadas para redigir o relatório

- **`docs/relatorio/modelo/`** — dois PDFs-gabarito (`documentação-do-sistema.pdf`,
  `modelo documentação pratica.pdf`) que servem de referência de estrutura/formato exigidos
  pela disciplina/avaliador. São só consulta — nunca editados nem gerados por nós.
- **`docs/` (raiz do projeto)** — fonte de verdade sobre o domínio, arquitetura e regras de
  negócio (ver seção "Fonte de verdade: leia `docs/` primeiro" acima); qualquer conteúdo do
  relatório sobre entidades/fluxos/regras deve ser consistente com esses arquivos.
- **`Backend/src/`** — para diagramas de sequência, a fonte da verdade são os arquivos reais
  de cada módulo (`*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.repository.ts`,
  `*.schema.ts`) e o código transversal em `shared/` (`validate.ts`, `errorHandler.ts`,
  `withTransaction.ts`). Diagramas devem retratar o **estado final pretendido** da
  arquitetura (ex.: autenticação JWT/sessão real), não andaimes temporários de teste/dev
  (ex.: o stub atual do `AuthMiddleware` que fixa `codUser = 1`).

### O que sobe no commit

- **Nada.** `docs/relatorio/` e `docs/ref/` são ignorados por completo no `.gitignore`
  (`docs/ref`, `docs/relatorio`) — fontes (`.tex`, `.puml`, `.mmd`), PNGs em `img/`, o
  `main.pdf` compilado e o `scripts/gerarDiagramaMermaid.ts` são todos locais, nunca
  versionados. Não crie exceções (`!padrão`) para liberar arquivos específicos dessas pastas
  sem antes confirmar com o usuário — a regra é ignorar as pastas inteiras.
- Gere o PDF normalmente para conferir o resultado (`cd docs/relatorio && latexmk`), mas isso
  é só para a entrega por fora do repositório — não afeta o que vai para o git.

## Ao concluir uma tarefa

- Confirme que todos os testes passam (`npm test` em `/Backend`).
- Rode o type-check (`npm run typecheck`).
- Se mudou entidades, esquema ou regras, **atualize os `docs/` correspondentes**.
- Não commite nem faça push sem o usuário pedir.

## Commits e descrições de MR

- Mensagens de commit e descrições de MR/PR devem ser sempre em **português (pt_BR)**.
- Siga o padrão Conventional Commits em português: `tipo(escopo): descrição` — ex.: `feat(localização): adicionar CRUD de Países`.
