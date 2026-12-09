# 05 — Modelo de Domínio

Transcrição do **Diagrama de Classes** (`Sistema de Compras - Diagrama de Classes.png`),
organizada por subdomínio. Cada classe lista seus **atributos** e suas **operações**
(métodos). As operações são o contrato de comportamento de cada entidade na camada de
domínio (ver [Arquitetura](02-arquitetura.md#camadas-sugeridas-do-backend-backendsrc)).

O mapeamento para tabelas, chaves e relacionamentos está em
[Modelo de Dados](06-modelo-de-dados.md). As regras de negócio que governam cada
operação estão em [Casos de Uso](07-casos-de-uso.md).

## Convenções de atributos comuns

Quase todas as entidades compartilham campos de **auditoria/controle** (ver
[Segurança](08-seguranca-e-autenticacao.md#auditoria)):

- `dtCriacao`, `dtEdicao` — timestamps de criação e última edição.
- `codUser` — usuário responsável pela operação (auditoria; FK formal ativada em EP-10).
- `isActive` — flag de soft-delete / ativação.

> **Grafias corrigidas na implementação:** o diagrama original continha erros tipográficos
> (`Forncedores`, `tenha`, `adicionarProsutoNfe`, `cfoPfodNfe`, `codUSer`).
> Todos foram corrigidos nos nomes de código — este documento já usa as formas corretas.

---

## 1. Localização (Geografia)

Hierarquia geográfica reutilizada por parceiros e veículos. Cadastros mais básicos do
sistema — primeiros candidatos do [Roadmap](09-roadmap.md).

### Paises
- **Atributos:** `codPais`, `pais`, `sigla`, `ddi`, `moeda`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- **Operações:** `consultarPaises()`, `adicionarPaises()`, `editarPaises()`, `removerPaises()`

### Estados
- **Atributos:** `codEstado`, `codPais`, `uf`, `estado`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- **Relacionamento:** pertence a um **País**.
- **Operações:** `consultarEstados()`, `adicionarEstados()`, `editarEstado()`, `removerEstados()`, `consultarPaises()`

### Cidades
- **Atributos:** `codCidade`, `codEstado`, `cidade`, `ddd`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- **Relacionamento:** pertence a um **Estado**.
- **Operações:** `consultarCidades()`, `adicionarCidade()`, `editarCidade()`, `removerCidade()`, `consultarEstados()`

---

## 2. Parceiros de negócio

Pessoas/empresas com quem a empresa transaciona. Todos referenciam **Cidade**
(ver [Localização](#1-localização-geografia)).

> Campos homônimos entre entidades (endereço, bairro, CEP, fone, CPF/CNPJ) recebem
> **sufixo de contexto** (`Forn`, `Cl`, `Transp`) para evitar ambiguidade em JOINs.
> Todos armazenados sem máscara — dígitos puros (ver [Modelo de Dados](06-modelo-de-dados.md#princípios-de-modelagem)).

### Fornecedores
- **Atributos:** `codForn`, `codCidade`, `fornecedor`, `nomeFantasia`, `enderecoForn`, `numeroForn`, `bairroForn`, `cepForn`, `foneForn`, `cpfCnpjForn`, `inscEstSubTrib`, `tipoPessoa`, `apelido`, `rg`, `dtNascimento`, `dtFundacao`, `genero`, `foneFixo`, `email`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- **Operações:** `consultarFornecedores()`, `adicionarFornecedor()`, `editarFornecedor()`, `removerFornecedor()`, `listarProdutosFornecedor()`, `listarContasPagarFornecedor()`
- **Liga-se a:** [Produtos](#3-produtos-e-catálogo) (via [ProdutoFornecedor](#produtofornecedor)), [Contas a Pagar](#contasapagar), [Compras](#6-compras), [NF-e](#7-fiscal-nf-e).

### Clientes
- **Atributos:** `codCliente`, `codCidade`, `codCondDePag`, `cliente`, `enderecoCl`, `numeroCl`, `bairroCl`, `cepCl`, `foneCl`, `cpfCnpjCl`, `inscEstClSubTrib`, `tipoPessoa`, `apelido`, `nomeFantasia`, `rg`, `dtNascimento`, `dtFundacao`, `genero`, `foneFixo`, `email`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- **Relacionamento:** referencia **Cidade** (`codCidade`) e **Condição de Pagamento** (`codCondDePag`).
- **Operações:** `consultarClientes()`, `adicionarCliente()`, `editarCliente()`, `removerCliente()`
- **Liga-se a:** [Contas a Receber](#contasareceber), [NF-e](#7-fiscal-nf-e).

> **Dados pessoais por tipo de pessoa (Clientes, Fornecedores e Transportadoras):** `tipoPessoa` (`FISICA`/`JURIDICA`)
> é o primeiro campo do formulário e decide o que se exibe. **Física:** `apelido`, `rg`, `dtNascimento`
> e `genero` (enum `Genero`: `MASCULINO`/`FEMININO`/`OUTRO`). **Jurídica:** `nomeFantasia` e `dtFundacao`.
> **Todos esses campos do tipo de pessoa são anuláveis** — nenhum é obrigatório, nem no Zod nem no
> formulário; quando informados, só o formato é validado. Continuam obrigatórios, para os dois tipos,
> `cpfCnpjCl`/`cpfCnpjForn`/`cpfCnpjTransp` (11 ou 14 dígitos) e o `email`;
> a inscrição estadual (`inscEstClSubTrib`, `inscEstSubTrib`, `inscEstTranspSubTrib`) é opcional e só existe para
> pessoa jurídica;
> `foneFixo` é opcional. Campos do outro tipo são descartados (gravados como `NULL`,
> `limparCamposDoOutroTipo`). Datas são `DATE`, não podem estar no futuro.


### Transportadoras
- **Atributos:** `codTransp`, `codCidade`, `codVeiculo`, `transportadora`, `nomeFantasia`, `tipoPessoa`, `enderecoTransp`, `numeroTransp`, `bairroTransp`, `cepTransp`, `foneTransp`, `cpfCnpjTransp`, `inscEstTranspSubTrib`, `tipoPessoa`, `apelido`, `rg`, `dtNascimento`, `dtFundacao`, `genero`, `foneFixo`, `email`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- **Operações:** `consultarTransportadoras()`, `adicionarTransportadora()`, `editarTransportadora()`, `removerTransportadora()`, `consultarVeiculos()`
- **Liga-se a:** [Veículos](#4-logística-e-veículos), [NF-e](#7-fiscal-nf-e).

---

## 3. Produtos e Catálogo

Núcleo de mercadorias da empresa (equipamentos, periféricos, acessórios e correlatos), com categorias. A classificação fiscal (NCM/SH) foi
removida do escopo do MVP — ver [Modelo de Dados](06-modelo-de-dados.md#princípios-de-modelagem).

### Produtos
- **Atributos:** `codProd`, `produto`, `undProduto`, `estoque`, `pesoBruto`, `pesoLiq` (a tela o calcula: `pesoBruto` × `estoque`; a coluna não é usada por ela), `custoProd`, `custoMedioProd`, `precoVenda`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- **Operações:** `consultarProdutos()`, `adicionarProduto()`, `editarProduto()`, `removerProduto()`, `consultarFornecedores()`, `consultarCategorias()`
- **Campos opcionais (anuláveis):** `custoProd`, `estoque`, `precoVenda`, `pesoBruto` e
  `pesoLiq` podem ficar em branco no cadastro — `null` significa "não informado". Quando
  informados, seguem as regras de formato (pesos e preço > 0; estoque inteiro de 0 a 99.999;
  custo ≥ 0). Na movimentação pelas compras, `estoque`/`custoProd` nulos valem 0.
- `custoProd` — custo unitário de referência: nasce com o **custo inicial** informado no
  cadastro (ou nulo, se não informado) e passa a ser o custo unitário da última compra lançada.
- `custoMedioProd` — custo médio ponderado; **nasce 0** e só é calculado pelas compras
  lançadas (o custo inicial não o define — Fase 4, Lote C-0). Na entrada de uma compra:
  `custoMedioProd = ( saldo × custo + quantidade × custoUnitário ) ÷ ( saldo + quantidade )`,
  em que `saldo` é o `estoque` antes da entrada, `custo` é o `custoMedioProd` atual (o
  `custoProd` enquanto o médio ainda for 0) e `custoUnitário` é o custo unitário do item da
  compra, já com o rateio das despesas (ver `CompraProduto.custoMedioProduto`). `custoProd` e
  `custoMedioProd` são persistidos e exibidos com **até 6 casas decimais**; o cálculo
  (custo unitário do item, média ponderada, estorno) é feito em BigInt, em milionésimos de
  real, arredondando uma única vez no resultado final.
- `precoVenda` — preço de venda, opcional e **editável** no cadastro, sujeito ao mesmo
  bloqueio de edição dos demais campos quando o produto tem compra ou NF-e vinculada
  (RN004 transversal / RN005 de Produtos); exibido no rodapé da compra (RN015 de Compras).
- `estoque` é o saldo do produto — a antiga coluna `saldoProd` duplicava esse valor e foi
  removida (3FN).
- **Imutáveis na edição:** `estoque`, `custoProd` e `custoMedioProd` são definidos no cadastro (estoque e custo iniciais); após a criação só são alterados por **compras** (movimentação de estoque / custo médio ponderado) — nunca por edição direta.
- O produto **não carrega código de categoria**: a relação com Categorias é **N:N** e vive
  na associativa `ProdutoCategoria`. Um produto tem **ao menos uma** categoria; a lista é
  gerenciada de forma embutida e atômica dentro do formulário de produto (mesmo padrão de
  Condição de Pagamento × Parcelas).

### Categorias
- **Atributos:** `codCategoria`, `categoria`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- **Operações:** `consultarCategorias()`, `adicionarCategoria()`, `editarCategoria()`, `removerCategoria()`
- Taxonomia **aberta**, mantida pelo usuário.

### ProdutoCategoria *(associativa Produto × Categoria — FK puras)*
- **Atributos:** `codProduto`, `codCategoria`
- **Operações:** `consultarProdutoCategorias()`, `adicionarProdutoCategoria()`, `removerProdutoCategoria()`
- Sem colunas de auditoria nem `isActive`: o vínculo não tem ciclo de vida próprio e sua
  remoção é exclusão física — o histórico protegido pelo soft delete vive em `Produtos` e
  `Categorias`. A exclusão de uma categoria vinculada a produto ativo é bloqueada (RN002).

### ProdutoFornecedor *(associativa Produto × Fornecedor — FK puras)*
- **Atributos:** `codProd`, `codForn`, `dtCriacao`, `dtEdicao`, `codUser`
- **Operações:** `inserirProdutoFornecedor()`, `editarProdutoFornecedor()`, `removerProdutoFornecedor()`, `listarProdutosFornecedor()`

---

## 4. Logística e Veículos

### Veiculos
- **Atributos:** `codVeiculo`, `codEstado`, `modeloVeiculo`, `marca`, `placaVeiculo`, `placaMercoSul`, `codAntt`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- **Operações:** `consultarVeiculos()`, `adicionarVeiculo()`, `editarVeiculo()`, `removerVeiculo()`, `consultarEstados()`
- **Liga-se a:** [Transportadoras](#transportadoras), [NF-e](#7-fiscal-nf-e) (via [VeiculoNfeEntradas](#veiculonfeentradas)).

### VeiculoNfeEntradas *(associativa Veículo × NF-e — FK puras)*
- **Atributos:** `modelo`, `numero`, `serie`, `codFornecedor`, `codVeiculo`
- Chave composta (`modelo`, `numero`, `serie`, `codFornecedor`, `codVeiculo`): a chave da
  [NF-e](#nfeentradas-nf-e-de-entrada-gerada-com-o-lançamento-da-compra) mais o veículo.
- **Operações:** `vincularVeiculoNfe()`, `desvincularVeiculoNfe()`

---

## 5. Financeiro

Condições/formas de pagamento, parcelamento e contas. Estrutura compartilhada entre
[Compras](#6-compras) (a pagar) e vendas (a receber).

### CondicaoDePagamento
- **Atributos:** `codCondDePag`, `descricao`, `juroCondPag`, `multaCondPag`, `descontoCondPag`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- **Operações:** `consultarCondicaoPagamento()`, `adicionarCondicaoPagamento()`, `editarCondicaoPagamento()`, `consultarParcelas()`, `removerCondicaoPagamento()`
- **Percentuais (`DECIMAL(5,2)`, em %):** `juroCondPag` refere-se ao **parcelamento** (um
  parcelamento pode ou não ter juros), independente de atraso: é a taxa **por parcela**
  aplicada pela Tabela Price ponderada na geração das parcelas da compra
  ([RN022](07-casos-de-uso.md#gerenciar-compras)) e separada em `ContasAPagar.juro`; `multaCondPag` e
  `descontoCondPag` são aplicados **na baixa** de cada conta a pagar gerada pela compra —
  multa se paga depois do vencimento, desconto se paga antes, nenhum no dia (ver RN009 de
  [Gerenciar Contas a Pagar](07-casos-de-uso.md#gerenciar-contas-a-pagar)).
- **Invariantes do plano de parcelamento** (validadas no backend, Zod):
  - Toda condição deve ter **≥ 1 parcela** (RN003).
  - Os `numDias` das parcelas devem ser **estritamente crescentes** — sem dias repetidos (RN004).
  - Os `numParcela` (informados manualmente) devem ser **únicos** na condição; a regra de dias crescentes acima é avaliada na ordem do `numParcela`.
  - **À vista = 1 dia** — `numDias` mínimo é 1; 0 não é permitido (RN005).
  - A soma dos `percentual` de todas as parcelas deve ser exatamente **100%** (RN006).

### FormaDePagamento
- **Atributos:** `codFormaDePag`, `formaDePag`, `prazoCompensacao`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- **Operações:** `consultarFormasDePagamento()`, `adicionarFormasDePagamento()`, `removerFormasDePagamento()`, `editarFormasDePagamento()`

### Parcelas
- **Atributos:** `codCondDePag`, `numParcela`, `codFormaDePag`, `percentual`, `numDias`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- **Chave primária composta:** (`codCondDePag`, `numParcela`). O `numParcela` é **definido manualmente** (1, 2, 3…), por condição, **sem geração automática** (sem identity/sequence): o usuário informa o número de cada parcela e o backend não o atribui.
- **Número único por condição:** o `numParcela` não pode repetir dentro da condição (Zod no conjunto embutido; 409 no `POST /api/parcelas` avulso). Não há restrição de ordem de registro — pode-se cadastrar a parcela 1 depois da 3.
- **Dias seguem o número:** a parcela de número maior não pode ter `numDias` menor (nem igual) ao da parcela de número imediatamente anterior (validado nos dois caminhos, conjunto embutido e avulso).
- **Relacionamento:** liga **Condição** e **Forma** de pagamento; gerenciadas **dentro** do formulário de condição (persistência atômica via `WithTransaction`).
- **Cancelamento:** uma parcela só pode ser cancelada **antes de ter sido paga** (RN007 de Parcelas).
- **Operações:** `consultarParcelas()`, `adicionarParcelas()`, `removerParcelas()`, `editarParcelas()`

### ContasAPagar
- **Atributos:** `numero`, `modelo`, `serie`, `parcela`, `codFornecedor`, `codFormaDePag`, `dtVencimento`, `valor`, `juro`, `desconto`, `multa`, `valorBaixa`, `dtBaixa`, `justificativaCancelamento`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- `numero` (VarChar(9) — número da nota), `modelo` (VarChar(2)), `serie` (VarChar(2)),
  `codFornecedor` (FK para o fornecedor emitente) e `parcela` (Int) formam a **chave primária
  composta** — chave natural do documento de compra parcelado, substituindo o antigo
  identificador substituto `codContasAPag`. O fornecedor entra na chave porque o mesmo
  número de nota pode existir para emitentes diferentes; por isso `codFornecedor` **não é
  editável** (vem da URL na edição). Mesmo tratamento aplicado a
  [ContasAReceber](#contasareceber) e [Compras](#compras).
- Conta a pagar **não referencia mais NF-e diretamente** (`codNfe` removido) — o vínculo com
  a nota fiscal deixa de ser uma FK formal em `ContasAPagar`.
- Conta a pagar **não referencia mais `Parcelas`** (`codParcela` removido) — `parcela` passa a
  ser o número da parcela do próprio documento, parte da chave natural, e não mais uma FK para
  a parcela da condição de pagamento; em seu lugar, `ContasAPagar` passa a referenciar
  **Forma de Pagamento** (`codFormaDePag`), espelhando `ContasAReceber`.
- `dtVencimento` e `valor` são a nomenclatura unificada dos antigos `vencFatura`/`vlrFatura`
  — mesmo nome usado em `ContasAReceber`.
- `juro`, `desconto` e `multa` são os encargos apurados no título. `valorBaixa` e `dtBaixa`
  registram o valor e a data em que o título foi efetivamente quitado — **nulos até a
  baixa**: a conta é **gerada automaticamente em aberto** por `adicionarCompra()` (uma por parcela da compra,
  com `dtVencimento` e `codFormaDePag` da parcela, `valor` = amortização e `juro` = juro daquela parcela
  (a soma é a prestação; juro 0 se a condição não tiver juros), `desconto`/`multa` = 0); o responsável
  financeiro a consulta e registra a baixa (`registrarBaixa()`) informando a `dtBaixa` — o
  Backend calcula a `multa` (atraso) ou o `desconto` (antecipação) pelos percentuais da
  condição da compra e grava o `valorBaixa` (valor + juro + multa − desconto). `justificativaCancelamento`
  é preenchida pelo cancelamento da **compra** do mesmo documento, com a justificativa dela.
- **Exclusão só pela compra cancelada:** não há edição, baixa, exclusão nem cancelamento
  avulso de conta a pagar (nem pela API — `PATCH .../cancelar` removido —, nem por botão na
  tela). A conta só é excluída (soft delete: `isActive = false` + justificativa) por
  `cancelarCompra()`: na mesma transação, depois de desativar a compra, o service de contas
  (`CancelarContasDaCompra`) **confere que a compra relacionada — mesmo `numero`, `modelo`,
  `serie` e fornecedor — está desativada** (409 se ainda ativa) e cancela cada parcela
  ainda não cancelada desse documento **pela chave primária completa** (documento +
  fornecedor + `parcela`). Conta a pagar sem compra correspondente não pode ser excluída.
- **Ordenação da listagem:** fornecedor → número da nota (`numero`) → número da parcela (`parcela`).
- `vlrTotal` *(calculado, não persistido — 3FN)* — `valor + juro + multa − desconto`, calculado pelo Backend a cada leitura (`shared/conta/contaTotal.ts`) e devolvido junto da conta; `POST .../calcular` dá a prévia ao formulário, que o exibe sob os campos de valor e encargos.
- **Operações:** `consultarContasPagar()`, `registrarBaixa()` (financeiro); a criação é interna a `adicionarCompra()` (uma conta por parcela, sem cadastro manual); a exclusão é interna a `cancelarCompra()` (`CancelarContasDaCompra`)

### ContasAReceber
- **Atributos:** `numero`, `modelo`, `serie`, `parcela`, `codCliente`, `codFormaDePag`, `dtVencimento`, `valor`, `juro`, `desconto`, `multa`, `valorBaixa`, `dtBaixa`, `justificativaCancelamento`, `numOdS`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- `numOdS` (anulável, FK → `OrdemDeServicos`): OS de origem quando a conta vem do
  faturamento de uma OS — referencia a OS e, pela chave, a nota. Nunca se mistura o número
  da OS com o da nota: uma OS pode gerar duas notas (peças e serviços), cada uma com suas
  contas; `GET /api/contas-receber?numOdS=N` reúne as contas da OS.
- `numero` (VarChar(9) — número da nota), `modelo` (VarChar(2)), `serie` (VarChar(2)),
  `codCliente` (FK para o cliente) e `parcela` (Int) formam a **chave primária composta** —
  chave natural do documento de venda parcelado, substituindo o antigo identificador
  substituto `codContasARec`. O cliente entra na chave e **não é editável** (vem da URL na
  edição). Mesmo tratamento aplicado a
  [Compras](#compras).
- Conta a receber **não referencia mais NF-e diretamente** (`codNfe` removido) — o vínculo com
  a nota fiscal deixa de ser uma FK formal em `ContasAReceber`.
- `dtVencimento` e `valor` são a nomenclatura unificada dos antigos `vencRecibo`/`vlrRecibo`
  — mesmo nome usado em `ContasAPagar`.
- `juro`, `desconto` e `multa` são os encargos apurados no título. `valorBaixa` e `dtBaixa`
  registram o valor e a data da quitação — **nulos enquanto a conta está em aberto**.
  `justificativaCancelamento` é preenchida no cancelamento pela origem.
- **Geração, baixa e cancelamento:** não há cadastro nem cancelamento avulso. A conta é gerada
  em aberto pela origem (Vendas — inclusive as do faturamento da OS) e cancelada só por ela; a única operação
  do usuário é a baixa, uma vez, que grava `valorBaixa` = `vlrTotal`.
- **Ordenação da listagem:** cliente → número da nota (`numero`) → número da parcela (`parcela`).
- `vlrTotal` *(calculado, não persistido — 3FN)* — `valor + juro + multa − desconto`, calculado pelo Backend a cada leitura (`shared/conta/contaTotal.ts`) e devolvido junto da conta; `POST .../calcular` dá a prévia ao formulário, que o exibe sob os campos de valor e encargos.
- **Operações:** `consultarContasReceber()`, `registrarBaixa()`; criação e cancelamento são internos à origem

---

## Vendas *(Fase 5 — backend implementado)*

### Vendas
- **Atributos:** `numero`, `modelo`, `serie`, `codCliente`, `codTransp`, `codCondDePag`, `dtEmissao`, `dtSaida`, `frete`, `seguro`, `despesas`, `numOdS`, `justificativaCancelamento` e auditoria; itens em `VendaProduto` (produtos) **ou** `VendaServico` (serviços) e parcelas em `VendaParcelas`.
- **Tipo (derivado, não persistido):** uma venda tem só produtos (`tipo = 'produtos'`, gera NF-e de saída e baixa o estoque) ou só serviços (`tipo = 'servicos'`, gera [NFS-e](#nfsesaidas-nfs-e-nota-de-serviço-da-venda-de-serviços), sem transporte nem despesas). Venda de serviços só nasce do faturamento da OS.
- `numOdS` (anulável, FK → `OrdemDeServicos`): OS de origem quando a venda vem do [faturamento da OS](#ordemdeservico); copiado para as Contas a Receber geradas. Filtro `GET /api/vendas?numOdS=N`.
- Chave (`numero`, `modelo`, `serie`, `codCliente`). O documento é emitido pela empresa: (`modelo`, `serie`, `numero`) não se repete entre clientes, nem após cancelamento.
- `vlrTotal` não é persistido: produtos + frete + seguro + despesas, calculado a cada leitura.
- **Lançamento (`adicionarVenda()`):** o `numero` é informado pelo usuário e a chave é validada antes (`validarChave()`, `GET /api/vendas/validar`; 409 se o documento já foi usado); preço e unidade do item vêm do produto, travados (só desconto por unidade); baixa o estoque sem alterar o custo médio; na mesma transação gera a NF-e de saída e uma Conta a Receber por parcela (`valor` = amortização, `juro` = juro da parcela).
- **Operações:** `consultarVendas()`, `simularVenda()`, `gerarParcelas()`, `adicionarVenda()`, `cancelarVenda()` (desativa venda, nota — NF-e ou NFS-e — e contas e devolve o estoque sem alterar o custo médio; 409 se alguma parcela foi recebida). Cancelar a venda de uma OS **faturada** devolve a OS a `Executada` (o grupo pode ser faturado de novo); de OS **entregue**, 409.

### VendaServico *(itens de serviço da venda — faturamento da OS)*
- **Atributos:** chave da venda + `codServico` (FK → `Servicos`), `quantidade`, `valorUnitario` e auditoria.
- Copiados dos serviços executados na OS (`ServicosOdS`: quantidade e valor gravado no lançamento). Sem desconto.

---

## 6. Compras

Registro de compras a fornecedores e os itens comprados. Operação transacional crítica
(ver [RNF06](04-requisitos.md#requisitos-não-funcionais)).

### Compras
- **Atributos:** `numero`, `modelo`, `serie`, `codForn`, `codTransp`, `codCondDePag`, `dtChegada`, `dtEmissao`, `dtEntrada`, `frete`, `seguro`, `despesas`, `justificativaCancelamento`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- `numero` (VarChar(9) — número da nota), `modelo` (VarChar(2)), `serie` (VarChar(2)) e
  `codForn` (FK para o fornecedor emitente) formam a **chave primária composta** — chave
  natural do documento de compra, substituindo o antigo identificador substituto
  `codCompra`. O fornecedor entra na chave porque o mesmo número de nota pode existir para
  emitentes diferentes; por isso `codForn` **não é editável** (vem da URL na edição) e
  `CompraProduto` o replica na FK composta para `Compras`.
- `dtChegada`, `dtEmissao` e `dtEntrada` — datas de chegada da mercadoria, emissão do
  documento de compra e da operação de entrada (registro no estoque), respectivamente;
  a data da operação equivale à entrada da compra (RN018). `dtEmissao` e `dtChegada` são
  datas só com dia, mês e ano (`AAAA-MM-DD`, sem horário nem fuso); `dtEntrada` segue
  com data e hora. `dtEmissao`, `dtChegada` e
  `dtEntrada` são obrigatórias; `dtEntrada` é preenchida com a data da operação no cadastro,
  que já é o lançamento.
- **Sem estado "aberto" (RN013):** a compra não tem rascunho nem edição e **não há coluna
  `situacao`** (migration `compras-sem-estado-aberto`): toda compra existente está lançada.
  Cancelada é derivada de `justificativaCancelamento`, como em Contas.
- **Lançamento (`adicionarCompra()`):** o cadastro é o lançamento; numa única transação, soma a `quantidade`
  de cada item ao `estoque` do produto, recalcula `custoMedioProd` (média ponderada; se
  ainda for 0, a média parte de `custoProd`), grava `custoProd` com o custo unitário do
  item e preenche `dtEntrada` (além de gravar cabeçalho, itens e parcelas). **Gera uma Conta a Pagar por parcela da compra**
  (em aberto, na mesma transação). Cancelar uma compra lançada estorna estoque e custo médio.
- **Totais e fechamento (RN012, RN015):** o total dos produtos aparece logo após a
  tabela de itens; o total da compra vem depois dos subtotais; ao final, o formulário
  apresenta **saldo** e **preço de venda**.
- **Cancelamento (RN014):** consulta → confirmar cancelamento → justificativa → popup
  de login/confirmação. Na mesma transação, a compra é desativada e as **contas a pagar**
  do mesmo documento (número, modelo, série e fornecedor) são excluídas (soft delete) com a
  justificativa da compra — é o único caminho de exclusão de uma conta a pagar.
- **Invariante de datas (RN004):** `dtChegada` não pode ser **anterior** a `dtEmissao`
  (pode ser igual ou posterior) e deve estar **entre `dtEmissao` e a data atual**
  (sem data de chegada futura).
- `frete`, `seguro` e `despesas` (outras despesas) — custos adicionais da operação de
  compra, somados ao custo dos produtos para compor o custo médio ponderado no
  recebimento. No formulário, os três (`frete`, `seguro` e `despesas`) são apresentados juntos
  **depois** da tabela de produtos, assim que há ao menos um item, seguidos do total da
  compra (`vlrTotal`). Somam-se ao total dos produtos no `vlrTotal` e são **rateados entre
  os produtos** proporcionalmente ao valor de cada um (RN011). Ficam bloqueados com as
  parcelas geradas (RN021).
- `vlrTotal` *(calculado, não persistido — 3FN)* — valor final da compra, calculado pelo
  Backend a cada leitura a partir dos itens e das despesas e só exibido ao Frontend: **total dos produtos** (Σ `quantidade × valorUnitario −
  desconto` de cada `CompraProduto`) **+ `frete` + `seguro` + `despesas`**. Os encargos
  da condição de pagamento (`juroCondPag`/`multaCondPag`/`descontoCondPag`) **não**
  entram no total — o juro vai para as parcelas e para o `juro` das contas a pagar (RN022), e
  multa e desconto aplicam-se na baixa de cada conta, não ao valor da compra. É o campo
  exibido como total geral da compra, logo abaixo das despesas.
- `justificativaCancelamento` — preenchida por `cancelarCompra()`, registra o motivo do
  cancelamento da compra; `cancelarCompra()` exige **reautenticação** do usuário
  (RN003 transversal, ver [Segurança](08-seguranca-e-autenticacao.md#reautenticação-para-cancelamento-rn003)).
- `codCondDePag` é **obrigatório** (`NOT NULL`) — toda compra precisa ter uma condição
  de pagamento definida. **Herança do fornecedor (RN006):** ao selecionar o fornecedor,
  `codCondDePag` é pré-preenchido com a condição cadastrada nele; o usuário pode
  **alterá-la apenas para aquela compra** — a alteração não é gravada de volta no
  cadastro do fornecedor.
- **Parcelas da compra (RN019–RN023):** após adicionar produtos o documento fiscal fica
  bloqueado (RN019); com parcelas geradas, documento e produtos ficam bloqueados (RN021).
  As parcelas são **geradas automaticamente** a partir da condição selecionada (RN022,
  `gerarParcelas()` — `POST /api/compras/parcelas`, cálculo no Backend) numa tabela embutida
  no formulário e podem ser **ajustadas só para a compra**, sem alterar a condição nem
  suas `Parcelas` originais (RN023). Ficam persistidas em `CompraParcelas` (ver abaixo),
  gravadas junto com a compra e sem edição posterior, como `CompraProduto`; a compra
  exige **≥ 1 parcela**, vencimentos crescentes e posteriores à emissão e **soma = total a prazo**
  (`vlrTotal` + juros da condição — RN023; 400 se divergir). Lançar a compra **gera uma Conta a Pagar para cada parcela** (vencimento e forma de pagamento da parcela; a prestação dividida em `valor` = amortização e `juro`).
- **Validação prévia do documento (RN007):** numa compra nova, `numero`/`modelo`/`serie`
  devem ser validados (formato e inexistência prévia no banco, via
  `validarDocumentoCompra()`) antes de liberar os demais campos do formulário.
- Compra **não referencia NF-e diretamente** (sem coluna de nota em `Compras`): é a
  [NF-e](#nfeentradas-nf-e-de-entrada-gerada-com-o-lançamento-da-compra) que
  usa **a mesma chave da compra** como chave primária (relação 1:1). **Lançar a compra gera
  a nota** na mesma transação (RN002 de Compras); `fretePorConta` e `infoCompl` são
  informados no formulário da compra, mas gravados só na nota. A API da compra devolve
  `situacaoNotaFiscal` (`'Gerada'`, `'Cancelada'` ou `null` — só em dado anterior à
  geração automática), derivada por subconsulta. A compra lançada é **consultada pela
  nota** (a rota de consulta da compra pela chave está desativada — RN003). **Cancelar a
  compra** (soft delete) cancela, na mesma transação, as contas a pagar e a nota; é
  recusado (409) se alguma parcela já foi paga.
- **Operações:** `consultarCompras()`, `validarDocumentoCompra()`, `adicionarCompra()` (já lança e gera contas a pagar e NF-e), `cancelarCompra()` (cancela também contas e NF-e), `consultarNotaFiscal()` (= consulta da compra lançada), `consultarCondicoesPagamento()`, `consultarProdutos()`, `consultarFornecedores()`, `consultarClientes()`, `consultarTransportadoras()`, `realizarCompra()`. ~~`consultarCompra()`~~ (por chave — desativada), ~~`gerarNotaFiscal()`~~ (manual — substituída pela geração no lançamento)
- **Liga-se a:** [Fornecedores](#fornecedores), [Transportadoras](#transportadoras), [Condição de Pagamento](#condicaodepagamento), [NF-e](#7-fiscal-nf-e).

### CompraProduto *(associativa Compra × Produto)*
- **Atributos:** `numero`, `modelo`, `serie`, `codProduto`, `quantidade`, `valorUnitario`, `desconto`, `unidade`, `dtCriacao`, `dtEdicao`, `codUser`
- `numero`, `modelo`, `serie` — chave estrangeira composta para [Compras](#compras) (substitui `codCompra`).
- `quantidade` (inteiro > 0, como `Produtos.estoque`) e `valorUnitario` — quantidade
  comprada e preço unitário do documento.
- `unidade` *(RN020)* — tipo de unidade do produto **naquela
  compra**, informado pelo usuário porque pode diferir de `Produtos.undProduto` (forma como
  o fornecedor vende × forma como a loja vende). Pré-preenchido com `undProduto`, editável
  só no item, sem gravar de volta no cadastro do produto.
- `desconto` — desconto em R$ aplicado **apenas por item** (RN016), entre 0 e
  `quantidade × valorUnitario`; a compra não tem desconto geral.
- `percentualRateio` e `valorRateio` *(calculados, não persistidos)* — rateio das despesas
  (`frete` + `seguro` + `despesas`) **sobre o produto** (RN011). O valor líquido do item é
  `( valorUnitario − desconto ) × quantidade`; o total dos produtos é a soma dos líquidos
  (RN012). Então:
  `percentualRateio = líquido do item ÷ total dos produtos × 100` e
  `valorRateio = ( líquido do item ÷ total dos produtos ) × ( frete + seguro + despesas )`.
  O percentual é apenas essa fatia arredondada em 2 casas (a soma pode diferir de 100%).
  Os centavos que sobram do arredondamento do valor vão para os itens de maior resto (método
  dos maiores restos), para que os rateios somem exatamente as
  despesas.
- `custoMedioProduto` *(calculado, não persistido)* — custo unitário final do item,
  `( líquido do item + valorRateio ) ÷ quantidade`, com 6 casas decimais (pode divergir do
  custo médio atual do produto). É recalculado a cada leitura e é o valor usado no
  lançamento como `custoUnitário` da média ponderada do produto.
- **Operações:** `consultarCompraProdutos()`, `adicionarCompraProduto()`

---

## 7. Fiscal (NF-e)

Modelagem da **Nota Fiscal Eletrônica** de entrada, gerada com o lançamento da compra.
Chave de acesso e campos tributários (CFOP, CSOSN, ICMS, IPI) foram retirados do escopo
atual — termos fiscais explicados no [Glossário](10-glossario.md). Suporte à emissão é
[RNF10](04-requisitos.md#requisitos-não-funcionais).


### CompraParcelas *(parcelas próprias da compra — RN022/RN023)*
- **Atributos:** `numero`, `modelo`, `serie`, `codForn`, `numParcela`, `codFormaDePag`, `valor`, `dtVencimento`, `dtCriacao`, `dtEdicao`, `codUser`
- Chave composta (`numero`, `modelo`, `serie`, `codForn`, `numParcela`); FK composta para [Compras](#compras) e FK para `FormaDePagamento`. Filha embutida da compra (sem `isActive`; remoção física na reconciliação), como `CompraProduto`.
- Nasce da condição de pagamento (`valor = vlrTotal × percentual` arredondado ao centavo, com a diferença de centavos na última parcela — parcelas de mesmo percentual têm sempre o mesmo valor; `dtVencimento = dtEmissao + numDias`), mas é **independente** dela: ajustar uma parcela da compra nunca altera `CondicaoDePagamento`/`Parcelas`.
### NFeEntradas *(NF-e de entrada gerada com o lançamento da compra)*
- **Atributos:** `modelo`, `numero`, `serie`, `codFornecedor`, `dhEmiNfe`, `dhSaiNfe`, `fretePorConta`, `infoCompl`, `dtReciboNfe`, `dtAcessoProduto`, `justificativaCancelamento`
- **Geração automática:** criada por `adicionarCompra()` na mesma transação do lançamento
  (sem geração manual). `fretePorConta` e `infoCompl` vêm do formulário da compra; as datas
  e os itens, da própria compra.
- **Chave primária composta (`modelo`, `numero`, `serie`, `codFornecedor`)** — as mesmas chaves da [compra](#compras) de origem, que também são FK composta para `Compras` (o documento da compra **é** a nota do fornecedor). Não há código gerado (`codNfe` foi removido): cada compra tem **exatamente uma NF-e, para sempre** — a nota cancelada continua ocupando a chave (como a compra cancelada).
- **Sem chave de acesso:** `chaveAcessoNfe` foi removida (migration `nfe-gerada-com-a-compra`).
- `dhEmiNfe` e `dhSaiNfe` — datas só com dia, mês e ano (`AAAA-MM-DD`, sem horário nem fuso), **preenchidas com as datas de emissão e chegada da compra** na geração.
- `fretePorConta` — Emitente, Destinatário, Terceiros, Próprio remetente, Próprio destinatário ou Sem frete; obrigatório no formulário da compra.
- `infoCompl` — informações complementares (bloco de notas), até 2000 caracteres, opcional no formulário da compra.
- Emitente (fornecedor, CPF/CNPJ, IE), transportadora, despesas (frete, seguro, outras), condição de pagamento e parcelas **vêm da compra** — não são colunas da nota (3FN).
- **Totais (calculados, não persistidos):** total dos produtos, total dos descontos e `vlrTotalNota` = produtos + frete + seguro + outras despesas (o mesmo `vlrTotal` da compra). Sem impostos.
- **Atributos (controle):** `dtCriacao`, `dtEdicao`, `codUser`, `isActive` — o cancelamento da compra grava a mesma justificativa na nota e `isActive = false`.
- **Operações (implementadas):** `consultarNotaFiscal()` (é também a consulta da compra lançada: traz itens, totais, condição de pagamento e parcelas), `gerarNotaDaCompra()` (interna, chamada por `adicionarCompra()`), `cancelarNotaDaCompra()` (interna, chamada por `cancelarCompra()`). Sem endpoints de geração, prévia de impostos ou cancelamento avulsos. **Pendentes (T-093/T-094):** `editarNotaFiscal()`, `solicitarNotaFiscal()`, `confirmarEntregaProduto()` (preenche `dtReciboNfe`/`dtAcessoProduto`), emissão junto à SEFAZ.

### ProdutoNfeEntradas *(itens da NF-e — associativa Produto × NF-e)*
- **Atributos:** `modelo`, `numero`, `serie`, `codFornecedor`, `codProduto`, `prodQtdNfe`, `prodVlrUnNfe`, `prodVlrDescNfe`, `dtCriacao`, `dtEdicao`, `codUser`
- Chave composta (`modelo`, `numero`, `serie`, `codFornecedor`, `codProduto`): a chave da nota mais o produto.
- Os itens são **exatamente** os produtos da compra: quantidade, valor unitário e desconto são copiados de `CompraProduto` na geração. Sem tributação: `prodCfopNfe`, `prodCsosnNfe`, `prodAliqIcmsNfe` e `prodAliqIpiNfe` foram removidos.
- **Calculado a cada leitura (não persistido):** valor do produto (`quantidade × valorUnitario − desconto`), em centavos.
- **Operações:** `adicionarProdutoNfe()` (na geração da nota), `listarProdutosNfe()`

### VeiculoNfeEntradas
Documentada em [Logística e Veículos](#veiculonfeentradas) — vincula o veículo de transporte à nota.

### NFSeSaidas *(NFS-e: nota de serviço da venda de serviços)*
- **Atributos:** `modelo`, `numero`, `serie`, `codCliente` (as chaves da venda, PK e FK para `Vendas`), `dtEmissao`, `infoCompl`, `justificativaCancelamento` e auditoria; itens em `ServicoNfseSaidas` (`codServico`, `quantidade`, `valorUnitario`).
- Gerada com o lançamento da venda de serviços (faturamento dos serviços da OS), na mesma transação, e cancelada junto com ela. Separada da NF-e de saída (produtos): não tem frete, transportadora nem datas de saída. Total = Σ `quantidade × valorUnitario`, calculado a cada leitura.
- **Operações:** consulta pela listagem `GET /api/notas-fiscais/servicos` (filtros `codCliente`, `numOdS`); a consulta pela chave é a da venda.

---

## 8. Atendimento (Ordem de Serviço)

Módulo central da Kaneko Informática (RF16) — recebimento, diagnóstico, execução e
entrega de equipamentos. Ver [Roadmap](09-roadmap.md#fase-os--ordem-de-serviço-⭐-módulo-central-da-kaneko-informática)
para a ordem de implementação (lotes OS-A/OS-B/OS-C).

> **Nota de revisão (Lote OS-A):** o esquema desta seção foi implementado no banco
> (migration `add-ordem-de-servico-tables`) **antes** desta revisão da documentação, com
> um desenho diferente do que constava aqui originalmente (chave substituta `codOS`,
> `status` como máquina de estados, `valorTotal`, `condicaoDePagamento`, peças via
> `Produtos`). Por decisão do responsável pelo projeto, **a migration já aplicada é a
> fonte de verdade** — esta seção foi reescrita para refletir o schema real; o desenho
> anterior foi descartado. A única correção feita sobre a migration original (por
> decisão do responsável pelo projeto) foi mover `posicao`/`checagem`/`obsProcedimento`/
> `dthFim` de `Procedimentos` para a nova tabela associativa
> [ProcedimentosOdS](#procedimentosods-checklist-de-checagens---associativa-os--procedimento),
> pois um único `codProcedimento` no cabeçalho da OS não comporta a checklist de
> múltiplas checagens por atendimento (ver migration
> `ajustar-procedimentos-checklist-ods`).

### Aparelhos *(unidade física recebida do cliente)*
- **Atributos:** `codAparelho`, `aparelho`, `serie`, `modelo`, `voltagem`, `garantia`,
  `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- `aparelho` (tipo/nome do aparelho, ex.: "Notebook"), `serie` (número de série), `modelo`
  e `garantia` (texto livre, ex.: "12 meses", "fora de garantia") são opcionais — nem
  sempre conhecidos no balcão (em branco = nulo); `voltagem` é obrigatória. São próprios
  daquela unidade específica (não de um catálogo — duas unidades do mesmo modelo têm garantias
  diferentes).
- **Não é cadastro de apoio pré-existente:** nasce junto com a Ordem de Serviço, na
  mesma transação de `abrirOS()` (RNF06) — não há tela nem rota própria de cadastro.
- **Liga-se a:** [OrdemDeServico](#ordemdeservico) (1:1, referenciado por `codAparelho`).

### Equipamentos *(ficha técnica de hardware/software da máquina)*
- **Atributos:** `codEquipamento`, `equipamento`, `grupoUser`, `soEq`, `socketEq`,
  `memoriaRam`, `tipoOffice`, `placaMae`, `bios`, `capacidadeRam`, `possuiSSD`,
  `possuiHD`, `capacidadeArmz`, `usoArmz`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- Ficha levantada para o computador **daquela OS específica** (specs reais da máquina
  recebida) — não é catálogo de configurações reaproveitável. `grupoUser` é o nome do
  grupo de usuários com acesso de rede àquele computador (por isso opcional — nem toda
  máquina está em rede); os demais campos técnicos são obrigatórios quando a ficha é
  informada, com mensagem em português que cita o campo (ex.: "Informe a capacidade de RAM
  do equipamento."). `soEq` aceita até 20 caracteres, inclusive a versão em números. No
  Frontend, começada a ficha, os obrigatórios ficam marcados (*) e o navegador aponta o que
  falta; um erro do Backend traz a seção à vista.
- **Não é cadastro de apoio pré-existente:** não nasce na abertura da OS — é levantada
  pelo técnico durante a **fase de diagnóstico** e criada por `registrarDiagnosticoOS()`
  (na mesma transação do diagnóstico, RNF06; nas chamadas seguintes a mesma ficha é
  atualizada). É **opcional**: se o técnico não a preencher, a OS segue sem Equipamento.
  Preenchida, valida todos os campos obrigatórios acima.
- **Liga-se a:** [OrdemDeServico](#ordemdeservico) (1:1, referenciado por `codEquipamento`,
  que é **anulável** — nulo até o diagnóstico registrar a ficha).

### Procedimentos *(catálogo de checagens padrão)*
- **Atributos:** `codProcedimento`, `procedimento`, `ordem`, `dtCriacao`, `dtEdicao`,
  `codUser`, `isActive`
- Cadastro de apoio simples (mesmo padrão de `Categorias`) — cada checagem padronizada
  (ex.: "Há lacres?", "Aparelho liga?") é cadastrada uma única vez e reutilizada em
  quantas OS forem necessárias; a resposta de cada checagem por atendimento vive em
  [ProcedimentosOdS](#procedimentosods-checklist-de-checagens---associativa-os--procedimento).
- `ordem` (obrigatória): posição na **checklist padrão**, definida na página Procedimentos
  (lista com mover para cima/baixo e "Salvar ordem" → `PUT /api/procedimentos/ordem`, com os
  códigos na ordem desejada); o novo procedimento entra no fim. Toda OS nasce com todos os
  procedimentos **ativos**, nessa ordem. `removerProcedimento()` é soft
  delete mesmo com checagens vinculadas: o procedimento **continua nas OS já abertas** e só
  deixa de entrar nas próximas (nem pode ser acrescentado a outra OS — 400). A edição
  também vale para o inativo: voltar o status a ativo o devolve às próximas aberturas.
  Procedimento já usado em OS não pode ser **renomeado** (409), só ter o status alterado.
- **Operações:** `consultarProcedimentos()`, `adicionarProcedimento()`,
  `editarProcedimento()`, `removerProcedimento()`

### ProcedimentosOdS *(checklist de checagens — associativa OS × Procedimento)*
- **Atributos:** `numOdS`, `codProcedimento`, `ordem`, `posicao`, `checagem`,
  `obsProcedimento`, `dthFim`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- Chave composta (`numOdS`, `codProcedimento`) — no máximo uma resposta por checagem do
  catálogo em cada OS. `ordem` é a sequência de execução da checklist (inteiro, obrigatório
  desde a criação da linha). `posicao` (posição física da observação em relação ao
  equipamento, ex.: "Embaixo"; **opcional**, até 8 caracteres), `checagem` (booleano — confirmada ou não), `obsProcedimento`
  (detalhe da observação, obrigatório quando `checagem = false`) e `dthFim` (data/hora em
  que a checagem foi finalizada, informada pelo técnico) nascem **nulos** e só são
  preenchidos no diagnóstico — a linha existe antes de ser checada.
- **Duas operações distintas, com responsabilidades separadas (RN009):**
  - `definirProcedimentosOS()` — gerencia a **estrutura** da checklist (quais
    procedimentos entram na OS e em que ordem). Sem tela desde a T-148: a checklist da OS
    é a padrão, definida e ordenada na página Procedimentos. É a única operação que adiciona, remove
    ou reordena itens; reconcilia por diferença de conjuntos pela chave `codProcedimento`
    (mesmo padrão de Parcelas), tocando só `codProcedimento`/`ordem` — nunca os campos de
    checagem.
  - `registrarDiagnosticoOS()` — **herda** a lista já definida e só preenche a checagem
    (`posicao` — opcional —, `checagem`, `obsProcedimento`, `dthFim`) de itens que já
    existem na estrutura; rejeita (400) qualquer `codProcedimento` que não faça parte da checklist da
    OS. Não adiciona, remove nem reordena (RN010: uma checagem com `checagem = false`
    exige `obsProcedimento` preenchido).
- **Operações:** `definirProcedimentosOS()`, `registrarDiagnosticoOS()`,
  `consultarProcedimentosOS()`
- **Liga-se a:** [OrdemDeServico](#ordemdeservico), [Procedimentos](#procedimentos-catálogo-de-checagens-padrão).

### OrdemDeServico
- **Atributos:** `numOdS`, `codCliente`, `atendente`, `dtAtendimento`, `dtExecucao`,
  `codAparelho`, `acessorio`, `defeito`, `obsBalcao`, `obsTecnica`, `entreguePara`,
  `tipoOdS`, `situacao`, `codEquipamento`, `historicoManutencao`, `solicitante`, `codCondDePag`,
  `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- `numOdS` — **inteiro auto-incrementado pelo banco** (`INTEGER GENERATED BY DEFAULT AS
  IDENTITY`), mesmo padrão das demais tabelas (`codX`), diferente da chave natural
  informada de `Compras`/`ContasAPagar`/`ContasAReceber`: a OS não tem um identificador
  de negócio natural a ser digitado na abertura, então o banco gera o valor — o
  formulário não pede nem valida formato de número de OS.
- **Relacionamento:** referencia **Cliente** (`codCliente`), **Aparelho**
  (`codAparelho`) e **Equipamento** (`codEquipamento`); agrega
  [ProcedimentosOdS](#procedimentosods-checklist-de-checagens---associativa-os--procedimento)
  e, a partir do Lote OS-B, [ServicosOdS](#servicosods-associativa-os--servico),
  [OrcamentoPecasOdS](#orcamentopecasods-associativa-os--peca---orçamento) e
  [SubstituirPecasOdS](#substituirpecasods-associativa-os--peca---substituição-efetiva).
- A OS **não tem condição de pagamento nem parcelas próprias** (a migration
  `faturamento-da-os` removeu `codCondDePag` e `ParcelasOdS`, criados na T-142): o pagamento
  é escolhido em cada venda do [faturamento](#ordemdeservico). O `valorTotal` **não é
  persistido**: é calculado a cada consulta (Σ serviços × `ServicosOdS.vlrUnitario`, preço
  copiado do catálogo no lançamento, + Σ peças substituídas).
- `justificativaCancelamento` é preenchida pelo cancelamento da OS.
- `atendente` (quem abriu a OS) e `solicitante` (quem solicitou o serviço, pode diferir
  do cliente cadastrado) são texto livre; `acessorio`, `obsBalcao`, `entreguePara` e
  `historicoManutencao` são opcionais.
- **`tipoOdS` × `situacao` — não confundir:** `tipoOdS` (texto livre, ex.: "Garantia",
  "Manutenção") **classifica** a OS por natureza do atendimento, é informado uma única
  vez na abertura e nunca muda sozinho — não representa progresso. `situacao` é a
  **máquina de estados** do atendimento (domínio fechado, validado em Zod, sem tabela de
  apoio — mesmo estilo de "domínio fechado simples" usado em campos como `tipoPessoa`),
  avança automaticamente conforme operações dedicadas são chamadas e nunca é setada
  diretamente pelo formulário. Chegou no Lote OS-B (a migration original da Fase OS não
  tinha essa coluna); valores possíveis: `Aberta` (default na abertura) → `Em execução`
  (após o primeiro `registrarDiagnosticoOS()`, e enquanto não há peça orçada pendente) →
  `Aguardando aprovação` (há ao menos uma linha de `OrcamentoPecasOdS` ativa com
  `aprovado = false`) → de volta a `Em execução` quando toda peça orçada é aprovada ou
  reprovada → `Executada` (execução salva: o serviço técnico está feito, ainda sem
  faturamento nem entrega) → `Faturada` (todos os grupos com itens faturados) → `Entregue`
  (equipamento retirado pelo cliente); `Cancelada` pelo cancelamento da OS (Lote OS-C). A
  migration `situacao-executada-e-faturada` passou as OS já executadas a `Executada` e
  renomeou `Concluída` (que se confundia com executada/entregue) para `Faturada`.
- **Abertura (`abrirOS()`):** cria o cabeçalho e, na mesma transação (RNF06), o
  registro de [Aparelhos](#aparelhos-unidade-física-recebida-do-cliente) daquela
  unidade — os dois nascem ou não nascem juntos. A ficha de
  [Equipamentos](#equipamentos-ficha-técnica-de-hardwaresoftware-da-máquina) **não** é
  criada na abertura: `codEquipamento` nasce nulo e a ficha é registrada no diagnóstico
  (`registrarDiagnosticoOS()`). Preenche `codCliente`, `atendente`,
  `acessorio`, `defeito`, `obsBalcao`, `tipoOdS`, `solicitante`; `situacao` nasce
  `Aberta`; `dtAtendimento`, `dtExecucao`, `obsTecnica` e `entreguePara` começam nulos.
  A checklist ([ProcedimentosOdS](#procedimentosods-checklist-de-checagens---associativa-os--procedimento))
  nasce com **todos os procedimentos ativos** do cadastro, na ordem do código; a ação
  **Procedimentos** ainda ajusta a lista até a execução.
- **Estrutura da checklist (`definirProcedimentosOS()` — RN009):** operação dedicada e
  separada do diagnóstico que define quais
  [ProcedimentosOdS](#procedimentosods-checklist-de-checagens---associativa-os--procedimento)
  entram na OS e em que `ordem`, reconciliando por diferença de conjuntos (chave
  `codProcedimento`) — nunca toca em campos de checagem. É pré-requisito do diagnóstico:
  um `codProcedimento` só pode ser checado depois de estar na estrutura.
- **Diagnóstico (`registrarDiagnosticoOS()`):** operação dedicada (não passa pelo
  `Update`) que define/atualiza `historicoManutencao`, preenche `dtAtendimento` (data do
  primeiro diagnóstico, se ainda nula) e preenche a checagem (`posicao`, `checagem`,
  `obsProcedimento`, `dthFim`) de itens já presentes na checklist herdada de
  `definirProcedimentosOS()` (RN009/RN010 — rejeita `codProcedimento` fora da estrutura;
  `checagem = false` exige `obsProcedimento`) **e** reconcilia o orçamento de peças
  pendente de aprovação ([OrcamentoPecasOdS](#orcamentopecasods-associativa-os--peca---orçamento),
  chave `codPeca`, por diferença de conjuntos) — o orçamento nasce junto do diagnóstico,
  pois é na inspeção que o técnico identifica o que precisa ser trocado e já cota o valor
  para o cliente aprovar. Registra também, quando informada, a ficha técnica do
  [Equipamento](#equipamentos-ficha-técnica-de-hardwaresoftware-da-máquina) da máquina
  (opcional: cria e vincula a `codEquipamento` na primeira vez, atualiza nas seguintes).
  Na primeira chamada (enquanto `situacao = 'Aberta'`), avança a
  OS para `Em execução`; ao final, recalcula `situacao` (`Aguardando aprovação` se restar
  peça orçada não decidida, `Em execução` caso contrário). **Depois da execução registrada
  (`dtExecucao` preenchida) o diagnóstico é recusado (409)** e só pode ser consultado.
- **Edição do diagnóstico (Frontend):** com o diagnóstico já registrado (`dtAtendimento`
  preenchida), a ação vira **Editar Diagnóstico** e só aparece enquanto houver peça
  pendente de aprovação (`situacao = 'Aguardando aprovação'`) e não houver execução; nela,
  só o checkbox de aprovação das peças pendentes é editável. A ação **Execução** só aparece
  depois do primeiro diagnóstico e some quando a execução é salva (`dtExecucao`
  preenchida) — a partir daí a execução fica só na consulta.
- **Execução (`registrarExecucaoOS()` — Lote OS-B):** operação dedicada que reconcilia,
  por diferença de conjuntos (mesmo padrão de `ProcedimentosOdS`/Parcelas), os serviços
  prestados ([ServicosOdS](#servicosods-associativa-os--servico), chave `codServico`) e
  atualiza `obsTecnica` — as observações técnicas finais do atendimento, registradas ao
  fim da execução, depois que o trabalho foi concluído (não mais no diagnóstico). Preenche
  também `dtExecucao` (data da primeira execução, se ainda nula), que fecha o diagnóstico,
  e passa a OS a `Executada`. Recusada (409) com peça aguardando aprovação e na OS
  faturada, entregue ou cancelada. No Frontend, Enter num campo não salva a execução e
  salvar sem observações técnicas pede confirmação (depois de salva ela não é editada).
- **Aprovação por item (Lote OS-B):** `aprovarOrcamentoPeca()` marca
  `OrcamentoPecasOdS.aprovado = true` para aquela peça; `reprovarOrcamentoPeca()` remove
  (soft delete) a linha — o cliente recusou aquele item. As duas recalculam `situacao` em
  seguida.
- **Substituição de peças (`registrarSubstituicaoPecasOS()` — Lote OS-B):** lançamento
  manual do técnico com os valores reais aplicados (podem divergir do orçamento — preço
  mudou, quantidade diferente), reconciliando
  [SubstituirPecasOdS](#substituirpecasods-associativa-os--peca---substituição-efetiva)
  por diferença de conjuntos (mesma filosofia de lista embutida e atômica de Parcelas ×
  Condição de Pagamento). Só é permitido substituir peça cujo orçamento para aquela OS
  tenha sido aprovado (`OrcamentoPecasOdS.aprovado = true`) — caso contrário, 409 PT.
- **Faturamento (`faturarOS()` — Lote OS-C):** a OS é faturada pelo módulo de
  [Vendas](#vendas), em até **duas vendas** vinculadas a ela (`Vendas.numOdS`): uma das
  **peças substituídas** — vendidas como o produto vinculado à peça (`Pecas.codProduto`), ao
  preço da OS (`vlrUnitarioPeca`), com baixa de estoque e **NF-e de saída** — e uma dos
  **serviços executados** (`VendaServico`, quantidade e valor da OS, com **NFS-e**). Cada venda
  gera as próprias Contas a Receber, com `numOdS`. O usuário informa só o documento fiscal
  emitido (modelo, série e número, validados como na venda), a condição (pré-preenchida
  com a do cliente), as parcelas e, nas peças, transporte e frete por conta; cliente, itens e
  valores vêm da OS. Pré-condições: OS `Executada` (execução salva) e grupo com itens ainda
  não faturado (409/400). Quando todo grupo com
  itens tem venda ativa, a OS passa a `Faturada`, na mesma transação.
  `GET /api/ordens-servico/:numOdS/faturamento` dá a prévia dos grupos (itens, totais e venda
  já gerada); `POST .../faturamento/parcelas` sugere as parcelas; `POST .../faturamento` fatura
  um grupo (`tipo` = `pecas` | `servicos`).
- **Entrega (`entregarOS()`):** só da OS `Faturada` **e com todas as parcelas das vendas
  da OS recebidas** (Contas a Receber com `numOdS` sem baixa → 409); grava `entreguePara` e
  passa a `Entregue` (`PATCH .../entrega`). A listagem de OS traz `vendaPecas`,
  `vendaServicos` (chaves das vendas ativas — botões **Consultar NF-e**/**Consultar NFS-e**)
  e `parcelasEmAberto` (o botão **Entregar** só aparece com zero).
- **Cancelamento (`cancelarOS()`):** cancela, na mesma transação, as vendas ativas da OS
  (notas, contas e estorno do estoque das peças; 409 se alguma conta já foi baixada) e a OS
  (`situacao = 'Cancelada'`, `isActive = false`, justificativa). OS entregue ou já cancelada:
  409 (`PATCH .../cancelar`). `garantiaDias` segue fora do escopo.
- **Operações do Lote OS-A:** `consultarOrdensServico()`, `abrirOS()`,
  `definirProcedimentosOS()`, `registrarDiagnosticoOS()`, `excluirOS()`,
  `consultarClientes()`. `excluirOS()` (`DELETE /api/ordens-servico/:numOdS`) é soft delete
  (`isActive = false`): a checklist, os serviços e as peças da OS permanecem no banco;
  OS inexistente ou já excluída retorna 404; OS com venda ativa (faturada) retorna 409 — ela
  é cancelada, não excluída.
- **Operações do Lote OS-B:** `registrarExecucaoOS()`, `aprovarOrcamentoPeca()`,
  `reprovarOrcamentoPeca()`, `registrarSubstituicaoPecasOS()`.
- **Operações do Lote OS-C:** `faturarOS()`, `entregarOS()`, `cancelarOS()` (módulo
  `faturamento-os`).
- **Liga-se a:** [Clientes](#clientes), [Aparelhos](#aparelhos-unidade-física-recebida-do-cliente),
  [Equipamentos](#equipamentos-ficha-técnica-de-hardwaresoftware-da-máquina),
  [Procedimentos](#procedimentos-catálogo-de-checagens-padrão) (via ProcedimentosOdS),
  [Servicos](#servicos-catálogo-de-serviços) (via ServicosOdS),
  [Pecas](#pecas-catálogo-de-peças-da-os) (via OrcamentoPecasOdS/SubstituirPecasOdS).

### Cargos *(cadastro de apoio de cargos internos)*
- **Atributos:** `codCargo`, `cargo`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- Cadastro de apoio simples (mesmo padrão de `Categorias`/`Procedimentos`).
- **Operações:** `consultarCargos()`, `adicionarCargo()`, `editarCargo()`, `removerCargo()`
- **Liga-se a:** [Funcionarios](#funcionarios-recursos-humanos-não-login).

### Funcionarios *(recursos humanos, não login)*
- **Atributos:** `codFuncionario`, `codCidade` → `Cidades`, `codCargo` → `Cargos`,
  `funcionario`, `funcFone`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- Substitui `Users` como referência de técnico responsável nas linhas de serviço —
  recursos humanos (quem presta o serviço), não login/autenticação (`Users` continua
  sendo a entidade de acesso ao sistema).
- **Dependentes (RN002):** o funcionário que é responsável por algum serviço executado em OS
  (`ServicosOdS` ativa) não pode ser editado nem excluído.
- **Operações:** `consultarFuncionarios()`, `adicionarFuncionario()`,
  `editarFuncionario()`, `removerFuncionario()`
- **Liga-se a:** [Cidades](#cidades), [Cargos](#cargos-cadastro-de-apoio-de-cargos-internos),
  [ServicosOdS](#servicosods-associativa-os--servico) (como responsável pela execução).

### Servicos *(catálogo de serviços)*
- **Atributos:** `codServico`, `servico`, `valor`, `dtCriacao`, `dtEdicao`, `codUser`,
  `isActive`
- Catálogo de serviços só com **descrição e valor** — preço fixo por linha de catálogo (não
  varia por OS, ao contrário do orçamento de peças, que é cotado por atendimento).
- **Responsável fora do catálogo:** `codFuncionario` foi removido (migration
  `responsavel-do-servico-na-execucao`); quem executa o serviço é definido a cada execução,
  em [ServicosOdS](#servicosods-associativa-os--servico).
- **Operações:** `consultarServicos()`, `adicionarServico()`, `editarServico()`,
  `removerServico()`
- **Liga-se a:** [OrdemDeServico](#ordemdeservico) (via ServicosOdS).

### Pecas *(catálogo de peças da OS)*
- **Atributos:** `codPeca`, `peca`, `codProduto`, `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- Cadastro de apoio simples — mais enxuto que `Produtos`, que continua sendo o catálogo
  de revenda; `Pecas` dá nome/identidade à peça orçada/substituída numa OS.
- `codProduto` (obrigatório, FK → `Produtos`): o produto vendido quando a peça é faturada
  pela OS — é ele que entra na NF-e de saída e tem o estoque baixado. As peças existentes
  ganharam um produto de mesmo nome (migration `faturamento-da-os`); peças diferentes podem
  apontar para o mesmo produto.
- **Operações:** `consultarPecas()`, `adicionarPeca()`, `editarPeca()`, `removerPeca()`
- **Liga-se a:** [OrdemDeServico](#ordemdeservico) (via OrcamentoPecasOdS/SubstituirPecasOdS),
  [Produtos](#produtos).

### ServicosOdS *(associativa OS × Servico)*
- **Atributos:** `codServico`, `numOdS`, `qtdServico`, `codFuncionario` → `Funcionarios`,
  `dtCriacao`, `dtEdicao`, `codUser`, `isActive`
- Chave composta (`codServico`, `numOdS`) — serviços efetivamente executados na OS.
  Gerenciada de forma embutida e atômica dentro de `registrarExecucaoOS()`, reconciliada
  por diferença de conjuntos pela chave `codServico` (mesmo padrão de ProcedimentosOdS).
- `codFuncionario` *(obrigatório)* — técnico responsável por aquele serviço **nesta
  execução**, informado em cada item do formulário de execução e gravado ao submetê-lo
  (criação ou atualização da linha). O service confere que o funcionário existe **e tem
  cargo Técnico** (comparação sem acento nem maiúsculas — `EhCargoTecnico`, em
  `modules/cargos/cargoTecnico.ts`); senão, 400. A consulta do Frontend aplica o mesmo
  filtro. A leitura da OS devolve também o nome do responsável (`funcionario`, via LEFT
  JOIN).
- **Liga-se a:** [Servicos](#servicos-catálogo-de-serviços), [OrdemDeServico](#ordemdeservico),
  [Funcionarios](#funcionarios-recursos-humanos-não-login).

### OrcamentoPecasOdS *(associativa OS × Peca — orçamento)*
- **Atributos:** `codPeca`, `numOdS`, `vlrPv`, `aprovado`, `dtCriacao`, `dtEdicao`,
  `codUser`, `isActive`
- Chave composta (`codPeca`, `numOdS`) — orçamento de peças pendente de aprovação do
  cliente; `aprovado` nasce `false`. Gerenciada de forma embutida e atômica dentro de
  `registrarDiagnosticoOS()` (reconciliação por diferença de conjuntos pela chave
  `codPeca`) — nasce junto do diagnóstico, não da execução. A decisão do cliente é
  **por item**, via operação dedicada
  (`aprovarOrcamentoPeca()`/`reprovarOrcamentoPeca()`) — não passa pelo `Update`
  genérico nem por uma aprovação em bloco. Reprovar remove (soft delete) a linha: o
  vocabulário de remoção já usado no resto do sistema representa a recusa do item.
- **Aprovação no diagnóstico:** cada item de `orcamentoPecas` de `registrarDiagnosticoOS()`
  leva `aprovado` (checkbox na tabela do orçamento; ausente = `false`), gravado na criação
  e na atualização da linha; a `situacao` é recalculada em seguida. As operações dedicadas
  `aprovarOrcamentoPeca()`/`reprovarOrcamentoPeca()` seguem no backend, sem uso pela tela.
- **Peça substituída:** enquanto houver substituição ativa da peça na execução, ela não pode
  ser desmarcada nem retirada do orçamento (409) — a substituição exige orçamento aprovado.
- **Peça removida orçada de novo:** a linha removida mantém a chave; incluí-la outra vez no
  diagnóstico reativa essa linha com o novo `vlrPv` e a aprovação informada.
- **Liga-se a:** [Pecas](#pecas-catálogo-de-peças-da-os), [OrdemDeServico](#ordemdeservico).

### SubstituirPecasOdS *(associativa OS × Peca — substituição efetiva)*
- **Atributos:** `codPeca`, `numOdS`, `qtdPeca`, `vlrUnitarioPeca`, `dtCriacao`,
  `dtEdicao`, `codUser`, `isActive`
- Chave composta (`codPeca`, `numOdS`) — peças efetivamente substituídas, com os valores
  reais aplicados pelo técnico (podem divergir do orçamento em `OrcamentoPecasOdS` — ex.:
  preço mudou, quantidade diferente do previsto). Lançamento **manual** do técnico (não
  gerado automaticamente na aprovação), gerenciado de forma embutida e atômica dentro de
  `registrarSubstituicaoPecasOS()`, reconciliado por diferença de conjuntos pela chave
  `codPeca` (mesma filosofia de lista de Parcelas × Condição de Pagamento). Só aceita
  peça cujo orçamento tenha sido aprovado (`OrcamentoPecasOdS.aprovado = true`) para
  aquela OS.
- **Liga-se a:** [Pecas](#pecas-catálogo-de-peças-da-os), [OrdemDeServico](#ordemdeservico).

---

## 9. Acesso e Usuários

### Users
- **Atributos:** `codUser`, `perfil`, `user`, `email`, `senha`, `dtCriacao`, `dtEdicao`, `isActive`
- **Operações:** `entrarConta()`, `sairConta()`, `registrarConta()`, `editarConta()`, `mudarSenha()`, `excluirConta()`
- **Papel central:** `codUser` aparece como referência de auditoria em quase toda
  entidade. Perfis e permissões em [Segurança e Autenticação](08-seguranca-e-autenticacao.md).

---

## Mapa de subdomínios

```
Localização ──< Parceiros ──< Compras >── Produtos
     │              │            │            │
     └──< Veículos  │            ▼            │
            │       │          NF-e ◀─────────┘
            └───────┴──────────▶ │
                    Financeiro ◀─┴──────── Atendimento (OS) ◀── Produtos (peças)
                         ▲                       ▲
                       Acesso (Users → auditoria em todas; técnico da OS)
```

## Documentos relacionados

- [Modelo de Dados](06-modelo-de-dados.md) — tabelas, PKs/FKs e normalização destas classes.
- [Casos de Uso](07-casos-de-uso.md) — regras de negócio que regem as operações.
- [Requisitos](04-requisitos.md) — RFs que estas entidades realizam.
- [Glossário](10-glossario.md) — significado dos campos fiscais.
