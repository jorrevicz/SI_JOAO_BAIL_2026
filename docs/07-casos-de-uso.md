# 07 — Casos de Uso

Fonte: `documentação-do-sistema.pdf` (seção "Descrição de Casos de Uso"). Cada caso de
uso corresponde a um módulo do [Modelo de Domínio](05-modelo-de-dominio.md) e realiza
um ou mais [Requisitos Funcionais](04-requisitos.md#requisitos-funcionais).

## Regras de negócio transversais

Aplicam-se a praticamente todos os casos de uso:

- **RN001 — Autenticação:** somente usuários autenticados podem acessar os recursos
  (exceto login/registro). Ver [Segurança](08-seguranca-e-autenticacao.md) e
  [RNF03](04-requisitos.md#requisitos-não-funcionais).
- **RN002 — Exclusão protegida:** não se exclui um registro relacionado a outros
  (integridade referencial). Implementação em
  [Modelo de Dados](06-modelo-de-dados.md#integridade-referencial-e-exclusão).
- **RN003 — Reautenticação para cancelamento:** toda operação de **cancelamento**
  (`cancelarCompra()` — que também cancela as contas a pagar e a NF-e da compra —,
  `cancelarContaReceber()`, cancelamento de parcela) exige que o usuário **reautentique**
  (informe a senha novamente) imediatamente antes de confirmar a ação, mesmo com sessão
  ativa. Detalhamento em
  [Segurança](08-seguranca-e-autenticacao.md#reautenticação-para-cancelamento-rn003).
- **RN004 — Edição protegida ([RNF13](04-requisitos.md#requisitos-não-funcionais)):**
  aplica-se a todo cadastro referenciado por FK de outra tabela (Países, Estados,
  Cidades, Categorias, Veículos, Condições de Pagamento, Formas de Pagamento, Clientes,
  Fornecedores, Produtos, Transportadoras). Duas camadas:
  - **Campos de valor/cálculo** (ex.: `estoque`/`custoMedioProd` de Produtos,
    `juroCondPag`/`multaCondPag`/`descontoCondPag` de Condição de Pagamento,
    `prazoCompensacao` de Forma de Pagamento) são **imutáveis desde o cadastro** — o
    backend omite esses campos do schema de update, **independente** de haver ou não
    dependente (RN004/RN007/RN008 específicas, já detalhadas nos módulos abaixo).
  - **Os demais campos** do registro só são editáveis enquanto **não houver dependente
    ativo** (`isActive = true`) referenciando-o em outra tabela; havendo, o `PUT` inteiro
    é rejeitado com `409` até o dependente ser desativado. Reaproveita a mesma checagem
    `HasDependents` usada na [exclusão protegida](#rn002---exclusão-protegida) (RN002),
    exceto quando o "dependente" é, na verdade, um **filho embutido** gerenciado de forma
    atômica dentro do próprio formulário do registro (ex.: Parcelas dentro de Condição de
    Pagamento) — nesse caso o filho embutido não conta como bloqueio, senão a própria
    edição do formulário pai (RN003–RN006 de Condição de Pagamento) ficaria impossível.

- **RN005 — Sem estado "pendente":** compras, contas (a pagar/receber) e ordens de
  serviço **não possuem estado intermediário "pendente"** (meio-termo). Cada documento
  está sempre em um estado definido do seu ciclo — Compras: nascem `lançadas`
  e só podem ser canceladas (ver [Gerenciar Compras](#gerenciar-compras), RN013); Contas: nascem baixadas
  e só podem ser canceladas — a pagar, só pelo cancelamento da compra (cancelamento derivado de `justificativaCancelamento`, sem coluna
  de status "pendente"); OS: máquina de estados própria (ver [Gerenciar Ordem de Serviço](#gerenciar-ordem-de-serviço)).
- **RN006 — Datas no padrão `dd/mm/aa`:** toda data exibida na interface segue o padrão
  brasileiro `dd/mm/aa` ([RNF14](04-requisitos.md#requisitos-não-funcionais)).

Pré-condição comum: **usuário previamente cadastrado** (respeitando RN001).
Ativação comum: **clicar no item de menu** correspondente.

## Catálogo de casos de uso

### Gerenciar Países
- **Ator:** Usuário · **RF:** RF01
- **RN002:** não excluir país relacionado a estados/cidades.
- **RN004 (transversal):** edição bloqueada enquanto houver estado ativo vinculado — ver
  [regras transversais](#regras-de-negócio-transversais).
- **Pós-condição:** cadastrar, consultar, editar e remover países.

### Gerenciar Estados
- **Ator:** Usuário · **RF:** RF02
- **RN002:** não excluir estado relacionado a cidades, fornecedores, etc.
- **RN004 (transversal):** edição bloqueada enquanto houver cidade ou veículo ativo
  vinculado — ver [regras transversais](#regras-de-negócio-transversais).
- **Pós-condição:** cadastrar, consultar, editar e remover estados.

### Gerenciar Cidades
- **Ator:** Usuário · **RF:** RF03
- **RN002:** não excluir cidade relacionada a clientes, fornecedores, transportadoras, etc.
- **RN004 (transversal):** edição bloqueada enquanto houver cliente, fornecedor ou
  transportadora ativo vinculado — ver [regras transversais](#regras-de-negócio-transversais).
- **Pós-condição:** cadastrar, consultar, editar e remover cidades.

### Gerenciar Veículos
- **Ator:** Usuário · **RF:** RF04
- **RN002:** não excluir veículo relacionado a transportadoras ou notas fiscais.
- **RN004 (transversal):** edição bloqueada enquanto houver transportadora ativa ou nota
  fiscal vinculada — ver [regras transversais](#regras-de-negócio-transversais).
- **Pós-condição:** cadastrar, consultar, editar e remover veículos.

### Gerenciar Condições de Pagamento
- **Ator:** Usuário · **RF:** RF05
- **RN002:** não excluir condição relacionada a clientes ou compras. As **parcelas não bloqueiam** a exclusão: não existem sem a condição, então são removidas (soft delete) junto com ela, na mesma transação.
- **RN003 — Parcela obrigatória:** toda condição deve ter ao menos uma parcela; condição sem parcelas é rejeitada (400).
- **RN004 — Ordenação de dias:** os `numDias` das parcelas devem ser estritamente crescentes (sem dias repetidos).
- **Número da parcela manual:** cada parcela tem `numParcela` **informado manualmente** (sem geração automática), único por condição (chave composta com `codCondDePag`); número repetido é rejeitado. Não há exigência de ordem de registro, mas os `numDias` devem crescer com o número: a parcela de número maior não pode ter dias menores (nem iguais) aos da anterior (400).
- **RN005 — À vista:** `numDias` mínimo é 1 (0 não permitido); parcela com 1 dia é exibida como "À vista".
- **RN006 — Percentual total:** a soma dos percentuais de todas as parcelas deve ser exatamente 100%; condição não pode ser salva se o total divergir.
- **RN007 — Custos imutáveis:** `juroCondPag`, `multaCondPag` e `descontoCondPag` são definidos no cadastro e **não podem ser alterados** na edição. O backend rejeita qualquer valor enviado no `PUT` (campos omitidos do schema de update).
- **RN004 (transversal):** os demais campos (`descricao`, `isActive`, lista de parcelas)
  ficam bloqueados para edição enquanto houver **cliente ou compra ativos** vinculados à
  condição — ver [regras transversais](#regras-de-negócio-transversais). Parcelas da
  própria condição **não** contam para esse bloqueio (são filho embutido, não dependente
  externo).
- **Pós-condição:** cadastrar, consultar, editar e remover condições de pagamento; parcelas gerenciadas de forma embutida e atômica junto à condição.

### Gerenciar Formas de Pagamento
- **Ator:** Usuário · **RF:** RF05 (complementar)
- **RN002:** não excluir forma de pagamento relacionada a parcelas ou contas.
- **RN008 — Prazo imutável na edição:** `prazoCompensacao` é definido no cadastro e **não pode ser alterado** na edição. O backend omite esse campo do schema de update.
- **RN004 (transversal):** os demais campos (`formaDePag`, `isActive`) ficam bloqueados
  para edição enquanto houver parcela, conta a pagar ou conta a receber ativas vinculadas
  — ver [regras transversais](#regras-de-negócio-transversais).
- **Pós-condição:** cadastrar, consultar, editar e remover formas de pagamento.

### Gerenciar Parcelas
- **Ator:** Usuário · **RF:** RF06
- **RN002:** não excluir parcela relacionada a condições de pagamento ou contas.
- Parcelas são gerenciadas **dentro** do formulário de Condição de Pagamento (RN003–RN006 aplicadas no conjunto); o endpoint standalone `/api/parcelas` permanece para consultas e ajustes avulsos (`/api/parcelas/:codCondDePag/:numParcela`).
- **Código manual, sem geração automática:** o `numParcela` é digitado pelo usuário; o banco não o gera. Número repetido é rejeitado (409); reutilizar o número de uma parcela removida (soft delete) a reativa.
- **RN003 (transversal):** cancelar uma parcela exige reautenticação — ver
  [regras transversais](#regras-de-negócio-transversais).
- **RN007 — Cancelamento só antes do pagamento:** uma parcela só pode ser **cancelada
  enquanto não tiver sido paga** — isto é, enquanto o título gerado a partir dela
  (conta a pagar/receber) não tiver `valorBaixa`/`dtBaixa`. *Observação:* as contas a pagar
  são geradas pela compra a partir de `CompraParcelas` (não de `Parcelas`), então a regra
  só se aplica a títulos sem vínculo formal com a parcela (ver
  [Contas a Pagar](#gerenciar-contas-a-pagar), RN004).
- Parcela **não** é alvo do [RN004 transversal](#regras-de-negócio-transversais):
  `ContasAPagar`/`ContasAReceber` guardam apenas `codFormaDePag` (não `codParcela` — o
  vínculo formal foi removido, ver migration `fix-contas-a-pagar`), então nenhuma tabela
  referencia uma parcela específica; permanece livremente editável.
- **Pós-condição:** cadastrar, consultar, editar e **cancelar** parcelas.

### Gerenciar Fornecedores
- **Ator:** Usuário · **RF:** RF07
- **RN002:** não excluir fornecedor relacionado a produtos, contas a pagar ou notas fiscais.
- **RN004 (transversal):** edição bloqueada enquanto houver compra, conta a pagar ou nota
  fiscal ativas vinculadas — ver [regras transversais](#regras-de-negócio-transversais).
- **Pós-condição:** cadastrar, consultar, editar, remover fornecedores e **listar
  produtos / contas a pagar** do fornecedor.

### Gerenciar Clientes
- **Ator:** Usuário · **RF:** RF08
- **RN002:** não excluir cliente relacionado a contas a receber ou compras.
- **RN004 (transversal):** edição bloqueada enquanto houver conta a receber ativa
  vinculada — ver [regras transversais](#regras-de-negócio-transversais).
- **Condição de pagamento obrigatória:** todo cliente tem uma condição de pagamento
  (como o fornecedor); a venda a pré-preenche ao escolher o cliente, alterável só para
  aquela venda.
- **Pós-condição:** cadastrar, consultar, editar e remover clientes, incluindo
  **consulta de condições de pagamento**.

### Gerenciar Produtos
- **Ator:** Usuário · **RF:** RF09
- **RN002:** não excluir produto relacionado a compras, fornecedores ou notas fiscais.
- **RN003 — Ao menos uma categoria:** deve permitir vinculação de **categorias e
  fornecedores** ao produto. A relação Produto × Categoria é **N:N**: o produto tem uma
  **lista** de categorias, com **no mínimo uma**, gerenciada de forma embutida e atômica
  dentro do formulário de produto (mesmo padrão de Condição de Pagamento × Parcelas).
  Categoria repetida na mesma lista é recusada com 400. O botão "Salvar" fica bloqueado
  enquanto não houver ao menos uma categoria.
- **RN004 — Estoque e custo imutáveis na edição:** `estoque` e o custo inicial (`custoProd`) são informados (opcionalmente — podem ficar nulos) no cadastro e **não podem ser alterados** por edição direta; `custoMedioProd` nasce 0 e não é informado. Após a criação, somente **compras lançadas** alteram esses valores (movimentação de estoque / custo médio ponderado / custo da última compra). O backend omite esses campos do schema de update. O **preço de venda** (`precoVenda`) é opcional e editável (RN005).
- **RN005 — Edição restrita:** na edição, só o **preço de venda** e a **lista de categorias**
  podem mudar, inclusive em produto vinculado a compras, vendas ou notas fiscais (exceção ao
  [RN004 transversal](#regras-de-negócio-transversais)). `produto`, `undProduto`, `pesoBruto`
  e `isActive` ficam bloqueados na tela e são omitidos do schema de update. A exclusão segue
  protegida pela RN002: como o sistema trabalha com soft delete, o vínculo em `CompraProduto`
  permanece mesmo depois que a compra é cancelada. A categoria (`Categorias`) continua com a
  edição bloqueada enquanto houver produto ativo vinculado a ela.
- **Peso líquido calculado:** `pesoBruto` × `estoque`, calculado na tela (formulário e
  listagem), sem ser informado nem gravado; sem um dos dois valores, fica em branco.
- **Pós-condição:** cadastrar, consultar, editar, remover produtos e fornecedores/categorias vinculados.

### Gerenciar Transportadoras
- **Ator:** Usuário · **RF:** RF10
- **RN002:** não excluir transportadora relacionada a veículos ou notas fiscais.
- **RN004 (transversal):** edição bloqueada enquanto houver compra ou nota fiscal ativas
  vinculadas — ver [regras transversais](#regras-de-negócio-transversais).
- **Pós-condição:** cadastrar, consultar, editar, remover transportadoras e **listar veículos**.

### Gerenciar Contas a Pagar
- **Ator:** Usuário · **RF:** RF11
- **RN003 (transversal):** a exclusão da conta a pagar acontece dentro de
  `cancelarCompra()`, que exige reautenticação — ver
  [regras transversais](#regras-de-negócio-transversais).
- **RN004 — Geração automática pela compra lançada:** a conta a pagar **não é criada
  pelo usuário nem a partir de outra conta** (não há `POST` nem botão de cadastro na tela
  de Contas a Pagar). Ao **lançar uma compra** ([Gerenciar Compras](#gerenciar-compras),
  RN013), o sistema gera, na mesma transação (RNF06), **uma conta a pagar para cada
  parcela** da compra (`CompraParcelas`), já preenchida: `numero`/`modelo`/`serie`/
  `codFornecedor` da compra, `parcela` (número da parcela), `codFormaDePag`,
  `dtVencimento` da parcela; `desconto` e `multa` nascem 0. A prestação (que já traz o
  juro da condição — RN022) é separada em `valor` = **amortização** e `juro` = **juro
  daquela parcela** (RN010), de modo que o total da conta é a própria prestação. A conta
  nasce **em aberto** (sem `dtBaixa`; `valorBaixa` guarda o total até a baixa regravá-lo).
- **RN010 — Decomposição em amortização e juro:** pela Tabela Price, sobre o saldo devedor
  (que começa no `vlrTotal` da compra), em ordem de número da parcela: juro do período =
  saldo × `juroCondPag`% (arredondado ao centavo); amortização = prestação − juro. Se a
  prestação não cobre o juro (ex.: condição 1%/99%), a amortização é 0, a prestação inteira
  é juro e o restante é somado ao saldo. A última parcela absorve o arredondamento, a soma
  das amortizações é exatamente o `vlrTotal`, a dos juros é `Σ parcelas − vlrTotal` e
  **nenhum valor fica negativo**, inclusive com parcelas ajustadas à mão
  (`DecomporParcelasPrice`, `compras.calculo.ts`). Com juro 0, `valor` = parcela e `juro` = 0.
- **RN008 — Baixa pelo responsável financeiro:** o usuário responsável pelo financeiro
  **consulta** a conta e **registra a baixa** (`registrarBaixa()`, `PATCH .../baixar`),
  informando só a `dtBaixa`: `multa`, `desconto` e `valorBaixa` são calculados pelo Backend
  (RN009) e gravados junto com a data. Conta já baixada ou cancelada não pode ser baixada de
  novo (409). Não há edição nem exclusão avulsa (`PUT` e `DELETE` inexistentes).
- **RN009 — Multa por atraso e desconto por antecipação na baixa:** a verificação do
  vencimento é feita **no momento da baixa** (não há rotina agendada): comparando `dtBaixa`
  com `dtVencimento` (dias `AAAA-MM-DD`), se a baixa é **anterior** ao vencimento aplica-se o
  **desconto** = `valor` da conta (amortização — RN010) × `descontoCondPag`%; se é **posterior**, a **multa** =
  `valor` × `multaCondPag`%; **no próprio dia** do vencimento, nenhum dos dois. Os
  percentuais vêm da condição de pagamento da **compra do mesmo documento** (`numero`,
  `modelo`, `serie`, fornecedor → `Compras.codCondDePag`); conta sem compra correspondente
  mantém a multa/desconto já gravados. O `juroCondPag` não é reaplicado na baixa — é juro do
  parcelamento, não de atraso, e já está no `juro` da conta (RN010); multa e desconto incidem
  só sobre a amortização, e o total pago é `valor + juro + multa − desconto`. Arredondamento único ao centavo, em centavos inteiros
  (`CalcularEncargosBaixa`, `shared/conta/contaTotal.ts`). O formulário de baixa pede a
  **prévia** (`POST .../baixar/previa`, nada é gravado) a cada mudança da data e exibe multa,
  desconto, o **Valor total da baixa** (`valor + juro`, sem multa nem desconto) e o campo **Diferença na
  baixa** (total já com a diferença, com o aviso `+multa` ou
  `−desconto` ao lado).
- **RN007 — Exclusão só a partir da compra cancelada:** a conta a pagar **não** pode ser
  cancelada nem excluída pela própria tela/API de Contas a Pagar (`PATCH .../cancelar`
  removido; a listagem só tem **Consultar**). Ela é excluída (soft delete:
  `isActive = false` + justificativa da compra) **somente** pelo cancelamento da compra
  do mesmo documento (`numero`, `modelo`, `serie`, fornecedor — ver
  [Gerenciar Compras](#gerenciar-compras), RN014): na mesma transação, o service de
  contas valida que a **compra relacionada está desativada** (409 se ainda ativa) e
  cancela cada parcela pela **chave primária completa**. Conta a pagar sem compra
  correspondente permanece ativa.
- **RN005 — Data da baixa no lugar da emissão:** a conta **não tem `dtEmissao`** (migration
  `remove-data-emissao-das-contas`): o vencimento vem da parcela da compra e `dtBaixa` registra o pagamento.
  `dtVencimento` é obrigatório (preenchido na geração) e `dtBaixa` é obrigatória na baixa, armazenados como `Date` (só **dia, mês e
  ano**, `AAAA-MM-DD`, sem horário nem fuso — migration `datas-de-negocio-somente-dia`). `dtBaixa` **não pode ser futura** (400 no Backend; o Frontend limita o
  calendário e avisa). Não há checagem cruzada entre as duas datas — pagar depois
  do vencimento é legítimo (com multa — RN009). O Frontend usa
  `<input type="date">` (ver princípio de datas em
  [docs/06](06-modelo-de-dados.md#princípios-de-modelagem)) no modal de baixa, pré-preenchido
  com a data de hoje.
- **RN006 — Ordenação da listagem:** a listagem é ordenada por **fornecedor**, depois
  por **número da nota** (`numero`) e, por fim, por **número da parcela** (`parcela`).
- **Pós-condição:** contas geradas pela compra lançada; consultar e registrar a baixa; a
  exclusão vem do cancelamento da compra.

### Gerenciar Contas a Receber
- **Ator:** Usuário · **RF:** RF12
- **RN004 — Gerada pela origem:** não há cadastro, edição, exclusão nem cancelamento avulso.
  A conta nasce **em aberto**, gerada pelas Vendas — inclusive as do faturamento da OS, que
  levam também a OS de origem (`numOdS`; coluna **OS** na listagem e filtro
  `?numOdS=` na API) —; só a origem a cancela.
- **RN005 — Data da baixa no lugar da emissão:** mesma regra de Contas a Pagar (sem
  `dtEmissao`; `dtVencimento` e `dtBaixa` obrigatórios, sem checagem cruzada) — ver RN005 de [Gerenciar Contas a Pagar](#gerenciar-contas-a-pagar).
- **RN006 — Ordenação da listagem:** a listagem é ordenada por **cliente**, depois por
  **número da nota** (`numero`) e, por fim, por **número da parcela** (`parcela`).
- **Baixa:** uma única vez, com data não futura (409 se cancelada ou já baixada);
  `valorBaixa` = `vlrTotal`.
- **Multa/desconto automáticos:** como em Contas a Pagar, saem dos percentuais da condição de
  pagamento da venda do mesmo documento, pela data da baixa × vencimento. Conta sem venda
  correspondente mantém os valores gravados.
- **Pós-condição:** consultar e **registrar a baixa** de contas a receber.

### Lançar Venda
- **Ator:** Usuário
- **Documento:** `modelo`, `serie`, `numero` e cliente são informados e validados antes de liberar o
  restante. (`modelo`, `serie`, `numero`) não se repete entre clientes, nem após cancelamento (409).
- **Preço e unidade:** vêm do cadastro do produto, sem edição; só há desconto por unidade, menor
  que o preço. Produto sem preço de venda não é vendido (400).
- **Estoque:** a venda baixa o estoque (409 se insuficiente) sem alterar o custo médio.
- **Parcelas:** a soma fecha no total a prazo (total + juros da condição); vencimentos
  crescentes e posteriores à emissão.
- **Pós-condição:** na mesma transação, venda, NF-e de saída e uma Conta a Receber em aberto por
  parcela. Não há rascunho nem edição.
- **Cancelamento:** com justificativa, desativa a venda, a NF-e e as contas e devolve os itens ao
  estoque, sem alterar o custo médio. Recusado (409) se alguma parcela já foi recebida ou se a
  venda já está cancelada.

### Gerenciar Ordem de Serviço
- **Atores:** Usuário, **Técnico**, **Cliente** (cada um em fluxo próprio) · **RF:** RF16
- **Lote OS-A (abertura, consulta, diagnóstico):**
  - **RN001 — Abertura atômica:** `abrirOS()` cria o cabeçalho da OS e, na mesma
    transação (RNF06), o registro de `Aparelhos` daquela unidade — os dois nascem ou não
    nascem juntos. A ficha de `Equipamentos` não é criada aqui: é levantada no
    diagnóstico (ver RN003) e `OrdemDeServicos.codEquipamento` nasce nulo.
  - **RN002 — Chave gerada:** `numOdS` é um inteiro auto-incrementado pelo banco
    (`INTEGER GENERATED BY DEFAULT AS IDENTITY`) na abertura — o requisitante não informa nem valida
    formato de número de OS (diferente do padrão de chave natural informada de
    `Compras`/`ContasAPagar`/`ContasAReceber`).
  - **RN003 — Diagnóstico não é edição livre:** `registrarDiagnosticoOS()` é operação
    dedicada (não passa pelo `Update` genérico) — atualiza `historicoManutencao`,
    preenche `dtAtendimento` (na primeira vez), preenche a checagem (`posicao` —
    opcional —, `checagem`, `obsProcedimento`, `dthFim` — informados pelo técnico) de itens **já
    existentes** na checklist de `ProcedimentosOdS` (ver RN009 — não adiciona, remove nem
    reordena) e reconcilia, por diferença de conjuntos, o orçamento de peças
    `OrcamentoPecasOdS` (chave `codPeca`) — o orçamento é cotado já na inspeção, junto do
    diagnóstico; registra a ficha técnica do `Equipamento` quando informada (opcional —
    cria e vincula à OS na primeira vez, atualiza nas seguintes; sem ela a OS segue sem
    Equipamento); ao final recalcula `situacao` (`Aguardando aprovação` se houver peça
    orçada ainda não decidida pelo cliente, `Em execução` caso contrário), mesmo padrão
    de Condição de Pagamento × Parcelas.
  - **RN009 — Estrutura da checklist é operação própria:** `definirProcedimentosOS()`
    define quais procedimentos entram na checklist de uma OS e em que ordem
    (`codProcedimento`/`ordem`), reconciliando por diferença de conjuntos (mesmo padrão
    de Parcelas) — independente do diagnóstico, que apenas herda essa lista e nunca a
    altera (não adiciona, remove nem reordena itens).
  - **RN010 — Checagem negativa exige observação:** no diagnóstico, um item com
    `checagem = false` só é aceito se `obsProcedimento` estiver preenchido — não é
    possível marcar um procedimento como não confirmado sem justificar.
  - **Pós-condição:** consultar, abrir, definir a estrutura da checklist e registrar
    diagnóstico (incluindo orçamento de peças) de ordens de serviço.
- **Consulta da OS:** a ação **Consultar** da listagem abre o formulário completo da ordem
  (cabeçalho e cliente, aparelho, checklist de procedimentos, histórico de manutenção,
  equipamento, orçamento de peças, serviços executados, peças substituídas e observações),
  com todos os campos bloqueados; a única ação é **Voltar**. Usa o detalhe já existente
  (`GET /api/ordens-servico/:numOdS`), sem alterar a OS. Está disponível também para OS inativa.
- **Lote OS-B (execução, aprovação):**
  - **RN005 — `tipoOdS` não é status:** `tipoOdS` classifica a OS livremente (ex.:
    "Garantia") e é definido uma única vez na abertura; `situacao` é a máquina de
    estados do atendimento, avança sozinha conforme as operações abaixo são chamadas e
    nunca é editável diretamente pelo formulário.
  - **RN006 — Execução reconcilia serviços e registra as observações finais:**
    `registrarExecucaoOS()` é operação dedicada que reconcilia, por diferença de
    conjuntos (mesmo padrão de `ProcedimentosOdS`/Parcelas), `ServicosOdS` (chave
    `codServico`) e atualiza `obsTecnica` — as observações técnicas registradas ao fim
    do atendimento, depois que o trabalho foi concluído.
  - **RN007 — Aprovação de orçamento é por item:** o cliente decide peça a peça, via
    operações dedicadas `aprovarOrcamentoPeca()` (marca `aprovado = true`) e
    `reprovarOrcamentoPeca()` (remove/soft delete a linha — a peça sai do orçamento
    ativo); não há aprovação em bloco nem edição via `Update` genérico. Cada decisão
    recalcula `situacao`.
  - **RN008 — Substituição de peça exige orçamento aprovado:**
    `registrarSubstituicaoPecasOS()` é lançamento manual do técnico, com os valores
    reais aplicados (podem divergir do orçamento), reconciliado por diferença de
    conjuntos (chave `codPeca`, mesma filosofia de Parcelas × Condição de Pagamento);
    só aceita peça com `OrcamentoPecasOdS.aprovado = true` para aquela OS — caso
    contrário, 409 PT.
  - **Pós-condição:** gerenciar cadastros de apoio (`Cargos`, `Funcionarios`,
    `Servicos`, `Pecas`), registrar execução de serviços/peças, aprovar/reprovar
    orçamento de peças e registrar substituição efetiva de peças.
- **Lote OS-C (faturamento, entrega, cancelamento):**
  - **RN011 — Faturamento pelas Vendas:** a OS é faturada pelo módulo de Vendas, em até
    **duas vendas** vinculadas à OS: uma das **peças substituídas** (NF-e de saída; cada
    peça é vendida como o **produto vinculado** a ela no cadastro de Peças, ao preço da OS,
    baixando o estoque) e uma dos **serviços executados** (NFS-e). Cliente, itens e
    valores são herdados da OS e ficam travados; o usuário informa o documento fiscal
    emitido (modelo, série e número — validados como na venda), a condição de pagamento
    (pré-preenchida com a do cliente), as parcelas (ajustáveis, como na compra) e, nas
    peças, transportadora, saída e frete por conta. Cada venda gera suas Contas a Receber
    com a OS de origem. O número da OS nunca é o número da nota.
  - **RN012 — Quando faturar:** só OS **Executada** (execução salva) e com o grupo ainda
    não faturado (409); grupo sem itens não é faturado (400) — no resumo do faturamento o
    botão **Confirmar** de cada grupo só aparece quando há algo feito nele. Quando todos os
    grupos com itens estão faturados, a OS passa a **Faturada**.
  - **RN013 — Entrega:** só da OS faturada e com todas as parcelas a receber das vendas
    da OS já baixadas (409 enquanto houver parcela em aberto); registra quem retirou
    (`entreguePara`) e passa a **Entregue**.
  - **RN014 — Cancelamento:** com justificativa e confirmação de identidade (popup só
    visual até o EP-10); cancela na mesma transação as vendas da OS (notas, contas e
    estorno do estoque) e a OS (**Cancelada**, inativa). Recusado se a OS foi entregue ou
    se alguma conta a receber já foi baixada (409). Antes da execução a OS é **excluída**
    (soft delete); depois de faturada, só cancelada (excluir responde 409).
  - **RN015 — Venda da OS cancelada à parte:** cancelar pela tela de Vendas uma venda de
    OS faturada devolve a OS a *Executada*, e o grupo pode ser faturado de novo; venda
    de OS entregue não pode ser cancelada.
  - **RN016 — Peça com produto vinculado:** o cadastro de Peças exige o produto vendido no
    faturamento (`codProduto`, escolhido pela consulta de produtos; 400 se não existe).
  - **RN017 — Situação da execução:** salvar a execução passa a OS a **Executada** — o
    serviço técnico está feito, sem confundir com **Faturada** nem com **Entregue** (o
    equipamento já retirado pelo cliente). A execução é recusada com peça aguardando
    aprovação (a ação some da listagem nesse caso) e na OS faturada, entregue ou cancelada.
  - **RN018 — Checklist padrão:** a OS nasce com todos os procedimentos ativos do
    cadastro. Excluir um procedimento (soft delete, permitido mesmo em uso) o mantém nas OS
    já abertas e o tira das próximas; reativá-lo pela edição (status ativo) o devolve.
    Procedimento em uso não pode ser renomeado.
  - **Telas:** na listagem de OS, **Consultar OS**; **Consultar NF-e**/**Consultar NFS-e**
    depois do faturamento de cada grupo; **Faturar** (OS executada) abre o resumo dos
    grupos, com **Confirmar** ou **Consultar venda** em cada um; **Entregar** (OS faturada e
    quitada); **Cancelar** (OS executada e não entregue; antes da execução, **Excluir**). Os
    rótulos não quebram linha. A página **Notas Fiscais** lista numa só tabela todas as
    notas geradas — entrada, saída e serviço (coluna Tipo e OS). Vendas mostra as colunas
    Tipo e OS, e a consulta da venda de serviços mostra os serviços e a NFS-e.
  - **RN019 — Ordem da checklist:** a página **Procedimentos** é a lista da checklist
    padrão, na ordem em que entra nas OS (mover para cima/baixo e salvar), com Editar e
    Excluir em cada linha. A OS não tem mais tela própria de procedimentos.
  - **Pós-condição:** OS faturada (vendas, notas e contas a receber geradas), entregue ou
    cancelada.

### Gerenciar Compras
- **Ator:** Usuário · **RF:** RF13
- **RN002 — NF-e gerada com o lançamento:** a nota fiscal de entrada **não é gerada
  manualmente**: lançar a compra (RN013) gera, na mesma transação (RNF06), a NF-e com as
  mesmas chaves da compra — uma por compra. Os únicos campos da nota informados pelo
  usuário estão no **formulário da nova compra**: **Frete por conta** (obrigatório) e
  **Informações complementares** (bloco de notas, opcional); eles **não são atribuídos à
  compra** (não são colunas de `Compras`), só à nota. O restante da nota é herdado da
  compra: as datas de emissão e chegada viram `dhEmiNfe`/`dhSaiNfe`, e quantidade, valor
  unitário e desconto de cada item são copiados para `ProdutoNfe`. A nota não tem chave de
  acesso nem impostos (CFOP, CSOSN e alíquotas de ICMS/IPI foram retirados).
- **RN003 — Compra consultada pela nota:** a compra lançada é consultada **apenas pela
  NF-e** (`GET /api/notas-fiscais/:numero/:modelo/:serie/:codFornecedor`, que traz
  cabeçalho, itens, totais, condição de pagamento e parcelas). A consulta da compra pela
  chave (`GET /api/compras/:numero/:modelo/:serie/:codForn`) está **desativada** — rota e
  controller comentados, não apagados. A listagem de Compras tem só dois botões por
  linha: **Consultar** (abre a nota) e **Cancelar** (RN014); não há mais Gerar NF-e.
- **RN004 — Data de chegada:** `dtChegada` não pode ser **anterior** a `dtEmissao`
  (pode ser igual ou posterior a ela) e deve estar **entre `dtEmissao` e a data
  atual** — não é permitida data de chegada futura. As datas de compras e contas
  (emissão, chegada, vencimento, baixa) são **somente dia, sem horário** (gravadas à
  meia-noite UTC); no formulário de compra emissão e chegada nascem com a data atual
  local, a emissão é livre e só a chegada tem o seletor limitado (mín. emissão, máx. hoje).
- **RN006 — Condição de pagamento herdada do fornecedor:** ao selecionar o
  fornecedor, `codCondDePag` é pré-preenchido com a condição de pagamento cadastrada
  nele; o usuário pode **alterá-la apenas para aquela compra** — a alteração não é
  gravada de volta no cadastro do fornecedor, que permanece íntegro para consultas
  futuras.
- **RN007 — Validação prévia dos códigos do documento:** numa **nova** compra, os
  demais campos do formulário só são liberados para edição depois que `numero`/
  `modelo`/`serie` forem validados (formato e inexistência prévia no banco) via
  consulta dedicada.
- **RN008 — (removida):** a compra não é mais excluída — sem estado "aberto", não há
  rascunho a descartar; a compra lançada só é cancelada (RN014). O número é mantido para
  não renumerar as demais regras.
- **RN009 — (removida):** a regra de posição das despesas (frete, seguro e outras
  despesas) deixou de existir; no formulário atual elas aparecem **depois** da tabela de
  produtos (ver RN019 e RN021). São rateadas entre os produtos (RN011) e somam-se ao total
  da compra. O número é mantido para não renumerar as demais regras.
- **RN010 — (removida):** a regra de apresentação do total da compra foi retirada. O total
  (`vlrTotal` = total dos produtos + frete + seguro + outras despesas) é exibido logo abaixo
  das despesas. O número é mantido para não renumerar as demais regras.
- **RN011 — Rateio de despesas nos produtos:** a tabela de produtos apresenta o rateio de
  cada produto tanto em **percentual** (fatia do produto no total dos produtos) quanto em
  **valor**: `valor do rateio = ( valor do produto ÷ total dos produtos ) × ( frete + seguro +
  despesas )`, em que o valor do produto é `( valor unitário − desconto ) × quantidade`. O
  custo unitário do item é `( valor do produto + valor do rateio ) ÷ quantidade`.
- **RN012 — Total dos produtos junto à tabela:** o **total dos produtos**
  (Σ ( valor unitário − desconto ) × quantidade de cada item) é exibido **logo após a tabela de
  produtos**, visível junto aos totais por coluna da própria tabela. A linha de totais cobre todas as colunas numéricas: quantidade, valor unitário,
  desconto, valor líquido, rateio (% e R$) e custo unitário — calculados no Backend.
- **RN013 — Lançamento direto, sem estado "aberto":** a compra **não tem rascunho nem
  edição**: não existe estado "aberto" (nem "pendente" — RN005 transversal) e a coluna
  `situacao` não existe. No formulário, o botão **Lançar compra** substitui o antigo
  "Salvar": ele cadastra a compra e efetiva a entrada numa única transação (RNF06) —
  grava cabeçalho, itens e parcelas, soma as quantidades ao estoque, recalcula o custo
  médio ponderado, atualiza o custo da última compra de cada produto e preenche
  `dtEntrada` — e **gera automaticamente uma Conta a Pagar para cada parcela** da compra
  ([Gerenciar Contas a Pagar](#gerenciar-contas-a-pagar), RN004) e a **NF-e de entrada**
  (RN002). O botão só é liberado com o frete por conta escolhido. Antes de lançar o
  Frontend pede confirmação. Não há `PUT`, `DELETE` nem `PATCH .../lancar`: a compra
  lançada só pode ser **cancelada** (com estorno de estoque e custo médio — RN014).
- **RN014 — Fluxo de cancelamento:** o botão **Cancelar** da listagem de Compras abre a
  **consulta da compra pela NF-e** (RN003) com o botão **Confirmar cancelamento**;
  o usuário informa a **justificativa** (`justificativaCancelamento`) e, por fim, um
  **popup de login/confirmação** valida a identidade — só então o cancelamento é
  efetivado (RN003 transversal). **Antes de qualquer operação de cancelamento é
  necessário fazer login novamente** (reautenticação). Toda compra ainda
  não cancelada pode ser cancelada — **exceto se alguma parcela já foi paga** (conta a
  pagar baixada → 409, nada é cancelado). O cancelamento é um **soft delete** da compra
  (`isActive = false`, que continua visível nas consultas com a justificativa) e, na mesma
  transação, **cancela o que depende dela**: as contas a pagar do mesmo documento (cada
  parcela pela chave primária completa, com a justificativa da compra — único caminho de
  exclusão de conta a pagar, ver [Gerenciar Contas a Pagar](#gerenciar-contas-a-pagar),
  RN007) e a **NF-e** (`isActive = false`, mesma justificativa — único caminho de
  cancelamento da nota). Não é preciso cancelar a nota antes. O cancelamento estorna
  estoque e custo médio de cada item (409 se o estoque atual já não comportar a quantidade
  comprada). Até o EP-10 o popup de senha
  é só do Frontend (o Backend ainda não confere a senha).
- **RN015 — Saldo e preço de venda ao final:** ao final do formulário a compra
  apresenta, por item, o **saldo** (estoque resultante do produto após a entrada) e o
  **preço de venda** cadastrado no produto (`Produtos.precoVenda`), ao lado do novo
  custo unitário, para conferência da margem.
- **RN016 — Desconto apenas por item:** o desconto é aplicado **somente por item** da
  compra (`CompraProduto`); não existe desconto geral sobre a compra.
- **RN017 — (removida):** o frete não é mais definido acima da tabela de produtos; fica
  junto de `seguro` e `despesas`, depois dela. O número é mantido para não renumerar as
  demais regras.
- **RN018 — Data da operação:** a data da operação equivale à **entrada da compra**
  (`dtEntrada`).
- **RN019 — Bloqueio do documento fiscal após adicionar produto:** assim que o usuário
  adiciona o **primeiro produto** à compra, os campos do documento fiscal
  (`numero`/`modelo`/`serie`, fornecedor, transportadora e as datas de emissão e chegada)
  ficam **bloqueados para edição**; as despesas (`frete`, `seguro`, `despesas`) passam a
  aparecer, editáveis, abaixo da tabela de produtos, seguidas do total da compra. O
  documento só volta a ser editável se todos os produtos forem removidos (ou, no caso das
  datas, após gerar as parcelas — RN021).
- **RN020 — Unidade do produto definida na compra:** o usuário pode **informar o tipo de
  unidade** (`unidade`, ex.: `UN`, `CX`, `KG`) de cada produto na compra, pois a unidade
  em que o fornecedor vende pode diferir da unidade de venda cadastrada em
  `Produtos.undProduto`. O campo é pré-preenchido com `undProduto` ao selecionar o
  produto, é editável **apenas naquele item da compra** e **não sobrescreve** o cadastro
  do produto (mesma filosofia da RN006).
- **RN021 — Bloqueio após gerar as parcelas:** depois de **gerar as parcelas** da
  compra, tudo o que está acima delas — **documento fiscal (RN019), produtos** (incluindo
  adicionar, editar e remover itens), **despesas** (`frete`, `seguro`, `despesas`) e
  **condição de pagamento** — fica **bloqueado para edição**, pois o parcelamento é
  calculado sobre o total já fechado (`vlrTotal`). Só os campos de **data de emissão e de
  chegada** (ao final do formulário) são liberados para preenchimento. Voltar à edição das
  seções bloqueadas exige **descartar as parcelas geradas** (com confirmação).
- **RN022 — Geração automática das parcelas da compra** (`POST /api/compras/parcelas`): a partir da **condição de
  pagamento selecionada pela consulta** (RN006), o usuário pode **gerar automaticamente
  as parcelas** numa **tabela dentro do formulário de compras**. Cada parcela da
  condição (`Parcelas`: `numParcela`, `percentual`, `numDias`, `codFormaDePag`) vira uma
  linha com vencimento = data de emissão + `numDias` e valor:
  - **sem juro** (`juroCondPag` = 0): `vlrTotal × percentual`, arredondado ao centavo;
  - **com juro** — **Tabela Price ponderada**: `j = juroCondPag / 100` é a taxa **por
    parcela** (o expoente é a posição 1, 2, …, n na ordem do `numParcela`; `numDias` não
    influi no juro). O `vlrTotal` é o valor presente: total a prazo
    `T = vlrTotal ÷ Σ ( percentualᵢ / 100 ÷ (1 + j)ⁱ )` e `parcelaᵢ = T × percentualᵢ`.
    A taxa interna de retorno do fluxo é o próprio `juroCondPag`; com percentuais iguais é a
    Price clássica.

  A diferença de centavos fica na **última** parcela (fecha o total, ou o total a prazo
  arredondado), e parcelas anteriores de mesmo percentual têm sempre o mesmo valor — ex.:
  R$ 1.000,00 em 4 × 25% a 2% = `262,62 + 262,62 + 262,62 + 262,64` (total a prazo
  R$ 1.050,50), e não quatro valores idênticos. A resposta traz também `juros` e
  `totalAPrazo`. O cálculo é feito **no Backend**. O juro **não** entra no `vlrTotal` da
  compra nem no total da NF-e.
- **RN023 — Parcelas ajustáveis só na compra:** o usuário pode **ajustar as parcelas**
  geradas (valor, vencimento, forma de pagamento, adicionar ou remover linhas), assim
  como edita os produtos. As edições valem **somente para aquela compra** e **nunca
  sobrescrevem** a condição de pagamento original nem suas `Parcelas` cadastradas.
  Invariantes: ao menos 1 parcela, vencimentos estritamente crescentes e **soma dos
  valores igual ao total a prazo** (o `vlrTotal` quando não há juro), recalculado pelo
  Backend no lançamento a partir da condição; o Frontend exibe total da compra, juros, total
  a prazo e a soma ao vivo, e bloqueia o salvamento enquanto divergir.
- **RN003 (transversal):** `cancelarCompra()` exige reautenticação — ver
  [regras transversais](#regras-de-negócio-transversais).
- **Pós-condição:** lançar (gerando contas a pagar e NF-e), consultar pela nota e cancelar
  compras (com a nota e as contas).

### Gerenciar Nota Fiscal
- **Atores:** Usuário, **Fornecedor, Cliente, Transportadora** (cada um em fluxo próprio).
- **RF:** RF14 · **RNF10** (emissão de NF-e).
- **Escopo implementado:** NF-e de **entrada**, **gerada automaticamente com o lançamento
  da compra** ([Gerenciar Compras](#gerenciar-compras), RN002) e usada, por padrão, como a
  **consulta da compra lançada** (RN003). Não há geração manual, NF-e avulsa, edição,
  exclusão nem cancelamento avulso — a nota é cancelada junto com a compra (RN014). A nota
  é identificada pelas **mesmas chaves da compra** (`modelo`, `numero`, `serie`,
  `codFornecedor`). A tela **Notas Fiscais** só lista e consulta.
- **Geração (no lançamento da compra, mesma transação — RNF06):** frete por conta e
  informações complementares vêm do formulário da nova compra; as datas de emissão e
  chegada da nota são as da compra; os itens são exatamente os produtos da compra
  (quantidade, valor unitário e desconto copiados). Documento, emitente, transporte,
  despesas, condição de pagamento e parcelas vêm da compra (não são colunas da nota).
  **Sem chave de acesso e sem impostos:** CFOP, CSOSN e alíquotas/valores de ICMS e IPI
  foram retirados (migration `nfe-gerada-com-a-compra`). Valor de cada item, total dos
  produtos e total da nota (= `vlrTotal` da compra) são calculados no Backend a cada
  leitura.
- **RN002:** fornecedor, cliente e transportadora participam de fluxos específicos
  (solicitar, confirmar entrega) — **pendentes (T-093)**, assim como a emissão junto à
  SEFAZ (T-094, fora do MVP).
- **Cancelamento:** só pelo `cancelarCompra()` (justificativa + reautenticação — RN003
  transversal; até o EP-10 o popup de senha é só do Frontend). A nota é desativada
  (`isActive = false`) com a justificativa da compra e continua visível nas consultas,
  ocupando a chave da compra.
- **Pós-condição:** consultar a nota de entrada (e, por ela, a compra). Pendentes: editar,
  solicitar, confirmar entrega/recebimento e fornecer dados de transporte.

### Gerenciamento do Usuário (Cadastro)
- **Atores:** Usuário · **RF:** RF15
- **RN001:** o usuário pode **registrar conta**.
- **RN002:** usuário logado pode entrar, editar, mudar senha, sair e acessar consultas.
- **Ativação:** "Entrar na Conta", "Registrar Conta" ou menu de gerenciamento do usuário.
- **Pós-condição:** usuário autenticado ou conta gerenciada com sucesso.
- Detalhamento em [Segurança e Autenticação](08-seguranca-e-autenticacao.md).

## Documentos relacionados

- [Requisitos](04-requisitos.md) — RF/RNF associados a cada caso de uso.
- [Modelo de Domínio](05-modelo-de-dominio.md) — operações que implementam cada fluxo.
- [Segurança e Autenticação](08-seguranca-e-autenticacao.md) — RN001, RN003 e papéis de ator.
