# 06 — Modelo de Dados

Esquema relacional que materializa o [Modelo de Domínio](05-modelo-de-dominio.md) no
PostgreSQL, acessado por **postgres.js** e versionado por **node-pg-migrate** (ver
[Stack](03-stack-tecnologica.md)). Atende ao
[RNF09](04-requisitos.md#requisitos-não-funcionais) (integração com banco relacional
conforme DER) e ao requisito de **formas normais**.

> As **migrations SQL** em `/Backend/src/db/migrations` são a fonte de verdade executável do
> schema; este documento é a referência conceitual. Os tipos TypeScript das tabelas são
> gerados a partir do banco pelo **kanel**.

## Princípios de modelagem

- **Formas normais (até 3FN):** sem grupos repetitivos (1FN); todos os atributos não-chave
  dependem da chave inteira (2FN); sem dependências transitivas (3FN).
- **Relações N:N via tabelas associativas com FK puras:** `ProdutoFornecedor`,
  `ProdutoCategoria`, `CompraProduto`, `ProdutoNfeEntradas`, `VeiculoNfeEntradas` — nenhuma carrega
  atributos redundantes copiados da entidade-pai nem valores calculados. Valores
  derivados — `Compras.vlrTotal` e, em `CompraProduto`, `percentualRateio`/`valorRateio`/
  `custoMedioProduto` — **não são colunas**: o Backend os calcula a cada leitura
  (`compras.calculo.ts`) e apenas os expõe ao Frontend.
- **Chaves substitutas:** cada entidade tem um identificador próprio auto-incrementado
  (`codX`). Esse mesmo `codX` serve como **cursor para paginação baseada em cursor**
  (*cursor-based pagination*) — sem uso de `OFFSET`. A exceção é `Compras`, que usa
  **chave primária composta natural** (`numero` VarChar(9), `modelo` VarChar(2),
  `serie` VarChar(2), `codForn`) — o próprio documento de compra (número, modelo, série e
  fornecedor emitente), sem `codCompra` substituto; `ContasAPagar` e `ContasAReceber`
  seguem o mesmo padrão, com o parceiro e a `parcela` na chave. 
- **Sufixo de contexto nos campos de endereço:** campos homônimos entre entidades
  (endereço, bairro, CEP, fone, CPF/CNPJ) recebem sufixo do subdomínio (`Forn`, `Cl`,
  `Transp`) para evitar ambiguidade em JOINs e respostas de API.
- **Dados sem máscara no banco:** CPF/CNPJ, CEP e telefone são armazenados como
  **dígitos puros**, sem pontuação ou formatação. A máscara de exibição é aplicada
  exclusivamente no front-end.
- **Tamanhos de campo explícitos:** todos os campos `String` possuem `@db.VarChar(n)`.
- **NCM/SH fora do escopo:** a tabela `NCM_SH` foi removida do banco; o campo
  `codNcmSH` foi removido de `Produtos`. A classificação fiscal não é requisito do MVP.
- **Auditoria denormalizada de forma controlada:** `dtCriacao`, `dtEdicao`, `codUser`,
  `isActive` repetem-se por entidade — são metadados de linha, não dados de domínio
  (ver [Segurança](08-seguranca-e-autenticacao.md#auditoria)). `codUser` é `INTEGER`
  anulável sem FK formal até EP-10 ativar a autenticação.
- **Exclusão lógica (soft delete):** `isActive = false` — preserva histórico fiscal e
  financeiro; exclusão física bloqueada por `ON DELETE RESTRICT` nas FKs.
- **Datas de NF-e como `Date`:** `dhEmiNfe` e `dhSaiNfe` armazenam só dia, mês e ano
  (tipo `Date`, sem horário nem fuso — migration `datas-de-negocio-somente-dia`),
  substituindo os campos separados `dtEmissaoNfe`, `hrEmissaoNfe`, `dtSaidaNfe`,
  `hrSaidaNfe` que existiam no diagrama original. O nome `dh…` foi mantido.
- **NF-e normalizada (migration `nfe-entrada-da-compra`):** o cabeçalho da nota perdeu os
  campos de item (`codProduto`, `cfopNfe`, `qtdProdNfe`, alíquotas e valores de ICMS/IPI —
  já vivem em `ProdutoNfeEntradas`), o `codVeiculo` (vive em `VeiculoNfeEntradas`), a transportadora e os
  documentos do emitente (vêm da compra e do fornecedor) e `modelo`/`numSerie` (substituídos
  pela chave da compra). Os valores calculados de `ProdutoNfeEntradas` (`prodBcIcms`,
  `prodVlrIcmsNfe`, `prodVlrIpiNfe`) também saíram — mesma decisão de Compras.
- **NF-e com a chave da compra (migration `nfe-chave-da-compra`):** o código gerado
  `codNfe` foi removido; a PK de `NFeEntradas` é a chave natural da compra
  (`modelo`, `numero`, `serie`, `codFornecedor`), e `ProdutoNfeEntradas`/`VeiculoNfeEntradas` passaram a
  referenciá-la por FK composta — mesmo padrão de `CompraProduto`/`CompraParcelas`.
- **NF-e gerada com a compra (migration `nfe-gerada-com-a-compra`):** a nota nasce no
  lançamento da compra e perdeu os campos que eram informados à mão — `chaveAcessoNfe` (e o
  índice único) e a tributação de `ProdutoNfeEntradas` (`prodCfopNfe`, `prodCsosnNfe`,
  `prodAliqIcmsNfe`, `prodAliqIpiNfe`). As datas das notas existentes foram alinhadas às da
  compra, e cada compra que ainda não tinha nota recebeu uma (itens copiados de
  `CompraProduto`; frete por conta "Destinatário" com transportadora e "Sem frete" sem ela;
  compra cancelada → nota cancelada com a mesma justificativa).
- **Toda coluna de data/hora é `TimestampTz` (UTC), nunca `Timestamp` sem fuso:** um
  valor "sem fuso" depende implicitamente do `TimeZone` da sessão do Postgres para ser
  reinterpretado corretamente — frágil a um dump/restore ou a uma sessão com fuso
  diferente. Migration `todas-datas-com-timezone` converteu todas as colunas do schema
  (auditoria `dtCriacao`/`dtEdicao` e datas de negócio) de `Timestamp(3)` para
  `TimestampTz(3)`; qualquer coluna de data/hora nova nasce direto como `TimestampTz`.
  O Backend sempre retorna/recebe ISO 8601 em UTC (sufixo `Z`); o Frontend formata para
  exibição no padrão brasileiro `dd/mm/aa` (e `dd/mm/aa HH:mm` onde a hora é
  relevante — [RNF14](04-requisitos.md#requisitos-não-funcionais)) a partir dos componentes UTC da data, nunca do fuso do navegador — ver
  `formatarData`/`formatarDataHora` em `Frontend/src/utils/formatters.ts`.
- **Datas de negócio são `Date` (só dia, mês e ano), sem horário nem fuso:** a exceção ao
  princípio acima — `Compras.dtEmissao`/`dtChegada`, `CompraParcelas.dtVencimento`,
  `ContasAPagar`/`ContasAReceber` (`dtVencimento`, `dtBaixa`) e
  `NFeEntradas.dhEmiNfe`/`dhSaiNfe` (migration `datas-de-negocio-somente-dia`;
  a conversão usou o dia UTC já gravado). `dtEntrada` (instante da operação) e a auditoria
  continuam `TimestampTz`. Na API essas datas trafegam como texto `AAAA-MM-DD` (o cliente
  postgres.js devolve `DATE` como string — `types.dateOnly` em `Backend/src/lib/db.ts` — e o
  kanel gera `string`; o Zod valida com `z.iso.date()`, rejeitando horário e dias
  inexistentes) e o `<input type="date">` do Frontend é enviado sem conversão.

## Tabelas e chaves

Legenda: **PK** chave primária · **FK** chave estrangeira.

### Localização
| Tabela | PK | FKs | Campos notáveis |
|--------|----|-----|-----------------|
| `Paises` | `codPais` | — | `sigla` (unique), `ddi`, `moeda` |
| `Estados` | `codEstado` | `codPais` → `Paises` | `uf` VarChar(2), `estado` VarChar(22) |
| `Cidades` | `codCidade` | `codEstado` → `Estados` | `cidade` VarChar(32), `ddd` VarChar(2) |

### Parceiros
| Tabela | PK | FKs | Campos notáveis |
|--------|----|-----|-----------------|
| `Fornecedores` | `codForn` | `codCidade` → `Cidades` | `nomeFantasia`, `enderecoForn`, `numeroForn` (Int, opcional, > 0), `bairroForn`, `cepForn` (8 díg.), `foneForn`, `cpfCnpjForn` (14 díg.), `inscEstSubTrib` (opcional, só pessoa jurídica), `tipoPessoa`, `apelido`, `rg`, `dtNascimento`, `dtFundacao`, `genero` (enum `Genero`), `foneFixo`, `email` |
| `Clientes` | `codCliente` | `codCidade` → `Cidades`, `codCondDePag` → `CondicaoDePagamento` (obrigatória — migration `cliente-condicao-pagamento-obrigatoria`; a venda a pré-preenche) | `enderecoCl`, `numeroCl` (Int, opcional, > 0), `bairroCl`, `cepCl` (8 díg.), `foneCl`, `cpfCnpjCl` (11/14 díg.), `inscEstClSubTrib` (opcional, só pessoa jurídica), `tipoPessoa`, `apelido`, `nomeFantasia`, `rg`, `dtNascimento`, `dtFundacao`, `genero` (enum `Genero`), `foneFixo`, `email` |
| `Transportadoras` | `codTransp` | `codCidade` → `Cidades`, `codVeiculo` → `Veiculos` | `nomeFantasia`, `tipoPessoa`, `enderecoTransp`, `numeroTransp` (Int, opcional, > 0), `bairroTransp`, `cepTransp` (8 díg.), `foneTransp`, `cpfCnpjTransp`, `inscEstTranspSubTrib` (opcional, só pessoa jurídica), `apelido`, `rg`, `dtNascimento`, `dtFundacao`, `genero` (enum `Genero`), `foneFixo`, `email` |

### Produtos e Catálogo
| Tabela | PK | FKs | Campos notáveis |
|--------|----|-----|-----------------|
| `Produtos` | `codProd` | — (a categoria é N:N, via `ProdutoCategoria`) | `estoque` INTEGER anulável (def. 0) — é o saldo do produto (a antiga `saldoProd` foi removida por duplicá-lo); `custoProd` Decimal(16,6) anulável (def. 0; custo inicial / da última compra); `custoMedioProd` Decimal(16,6) (def. 0, só calculado pelas compras lançadas); `precoVenda` Decimal(10,2) anulável; `pesoBruto`/`pesoLiq` anuláveis — nulo = "não informado" (migration `produtos-campos-opcionais`); `undProduto` obrigatório |
| `Categorias` | `codCategoria` | — | `categoria` VarChar(40) |
| `ProdutoCategoria` | (`codProduto`, `codCategoria`) | → `Produtos`, → `Categorias` | associativa N:N — FK puras, sem auditoria nem `isActive`; remoção é exclusão física. Índice `ProdutoCategoria_codCategoria_idx` cobre o caminho categoria → produtos |
| `ProdutoFornecedor` | (`codProd`, `codForn`) | → `Produtos`, → `Fornecedores` | associativa N:N — FK puras |

### Logística
| Tabela | PK | FKs | Campos notáveis |
|--------|----|-----|-----------------|
| `Veiculos` | `codVeiculo` | `codEstado` → `Estados` | `modeloVeiculo`, `marca`, `placaVeiculo` VarChar(7), `placaMercoSul`, `codAntt` |
| `VeiculoNfeEntradas` | (`modelo`, `numero`, `serie`, `codFornecedor`, `codVeiculo`) | → `NFeEntradas` (composta de 4 colunas), → `Veiculos` | associativa N:N — herda a chave composta da NF-e (`codForn` virou `codFornecedor`, parte da FK) |

### Financeiro
| Tabela | PK | FKs | Campos notáveis |
|--------|----|-----|-----------------|
| `CondicaoDePagamento` | `codCondDePag` | — | `descricao` VarChar(60), `juroCondPag`, `multaCondPag`, `descontoCondPag` |
| `FormaDePagamento` | `codFormaDePag` | — | `formaDePag` VarChar(50), `prazoCompensacao` |
| `Parcelas` | (`codCondDePag`, `numParcela`) | `codCondDePag` → `CondicaoDePagamento`, `codFormaDePag` → `FormaDePagamento` | `numParcela` Int **informado manualmente, sem identity** (por condição, único), `percentual` Decimal(5,2), `numDias` |
| `ContasAPagar` | (`numero`, `modelo`, `serie`, `codFornecedor`, `parcela`) | `codFornecedor` → `Fornecedores`, `codFormaDePag` → `FormaDePagamento` | `numero` VarChar(9), `modelo` VarChar(2), `serie` VarChar(2), `parcela` Int, `dtVencimento` `TimestampTz(3)` obrigatória (sem `dtEmissao`: a `dtBaixa` ocupa o lugar), `valor` (amortização), `juro` (do parcelamento), `desconto`, `multa`, `valorBaixa`, `dtBaixa` anulável (a conta nasce em aberto), `justificativaCancelamento` VarChar(255) |
| `ContasAReceber` | (`numero`, `modelo`, `serie`, `codCliente`, `parcela`) | `codCliente` → `Clientes`, `codFormaDePag` → `FormaDePagamento`, `numOdS` → `OrdemDeServicos` (anulável — OS de origem do faturamento) | `numero` VarChar(9), `modelo` VarChar(2), `serie` VarChar(2), `parcela` Int, `dtVencimento` `DATE` obrigatória (sem `dtEmissao`), `valor`, `juro`, `desconto`, `multa`, `valorBaixa`/`dtBaixa` anuláveis (a conta nasce em aberto), `justificativaCancelamento` VarChar(255) |

### Atendimento (Ordem de Serviço)
| Tabela | PK | FKs | Campos notáveis |
|--------|----|-----|-----------------|
| `Aparelhos` | `codAparelho` | — | `aparelho`/`serie`/`modelo`/`garantia` opcionais (os dois últimos desde a migration `aparelho-opcionais-so-maior`), `voltagem` obrigatória — unidade física do cliente, nasce com a OS |
| `Equipamentos` | `codEquipamento` | — | `equipamento`, `grupoUser` (opcional), `soEq` VarChar(20) (aceita a versão, ex.: "WINDOWS 10"), `socketEq`, `memoriaRam`, `tipoOffice`, `placaMae`, `bios`, `capacidadeRam`, `possuiSSD`, `possuiHD`, `capacidadeArmz`, `usoArmz` — ficha técnica da máquina daquela OS; opcional, criada no diagnóstico (não na abertura) |
| `Procedimentos` | `codProcedimento` | — | `procedimento` VarChar(150), `ordem` (> 0, posição na checklist padrão — migration `procedimentos-ordem`) — catálogo de checagens padrão |
| `ProcedimentosOdS` | (`numOdS`, `codProcedimento`) | → `OrdemDeServicos`, → `Procedimentos` | associativa N:N — `posicao` VarChar(8) opcional, `checagem` VarChar(8), `obsProcedimento` VarChar(244) opcional, `dthFim` — checklist respondido por OS |
| `OrdemDeServicos` | `numOdS` INTEGER (`GENERATED BY DEFAULT AS IDENTITY`) | `codCliente` → `Clientes`, `codAparelho` → `Aparelhos`, `codEquipamento` → `Equipamentos` (anulável — preenchida no diagnóstico) | `atendente`, `solicitante`, `defeito` obrigatórios; `dtAtendimento`, `obsTecnica`, `historicoManutencao`, `entreguePara`, `dtExecucao`, `acessorio`, `obsBalcao`, `justificativaCancelamento` opcionais (condição e parcelas ficam nas vendas do faturamento — `codCondDePag` e `ParcelasOdS` removidos pela migration `faturamento-da-os`); `tipoOdS` (classificação livre, ex.: "Garantia"); `situacao` VarChar(24) (máquina de estados — Lote OS-B, `DEFAULT 'Aberta'`, domínio fechado só em Zod, sem tabela de apoio) |
| `Cargos` | `codCargo` | — | `cargo` VarChar(15) — Lote OS-B |
| `Funcionarios` | `codFuncionario` | `codCidade` → `Cidades`, `codCargo` → `Cargos` | `funcionario`, `funcFone` — Lote OS-B |
| `Servicos` | `codServico` | — | `servico`, `valor` — catálogo de serviços, Lote OS-B (o responsável saiu do catálogo — migration `responsavel-do-servico-na-execucao`) |
| `Pecas` | `codPeca` | `codProduto` → `Produtos` (obrigatório — produto vendido no faturamento da OS) | `peca` — catálogo simplificado de peças da OS, Lote OS-B |
| `ServicosOdS` | (`codServico`, `numOdS`) | → `Servicos`, → `OrdemDeServicos`, `codFuncionario` → `Funcionarios` | associativa N:N — `qtdServico`, `vlrUnitario` Decimal(10,2) (preço copiado do catálogo no lançamento) e o técnico responsável por aquela execução (`codFuncionario`, obrigatório), Lote OS-B |
| `OrcamentoPecasOdS` | (`codPeca`, `numOdS`) | → `Pecas`, → `OrdemDeServicos` | associativa N:N — `vlrPv`, `aprovado` (aprovação por item; reprovar = soft delete da linha), Lote OS-B |
| `SubstituirPecasOdS` | (`codPeca`, `numOdS`) | → `Pecas`, → `OrdemDeServicos` | associativa N:N — `qtdPeca`, `vlrUnitarioPeca` Decimal(10,2) (lançamento manual do técnico, só para peça orçada aprovada), Lote OS-B |

### Compras
| Tabela | PK | FKs | Campos notáveis |
|--------|----|-----|-----------------|
| `Compras` | (`numero`, `modelo`, `serie`, `codForn`) | `codForn` → `Fornecedores`, `codTransp` → `Transportadoras`, `codCondDePag` → `CondicaoDePagamento` (obrigatória) | `numero` VarChar(9), `modelo` VarChar(2), `serie` VarChar(2), `dtEmissao`/`dtChegada` obrigatórias e `dtEntrada` (obrigatória, data do lançamento) — `dtChegada` ≥ `dtEmissao` e ≤ data atual, `frete`, `seguro`, `despesas`, `justificativaCancelamento` VarChar(255) |
| `CompraProduto` | (`numero`, `modelo`, `serie`, `codForn`, `codProduto`) | → `Compras` (composta de 4 colunas), → `Produtos` | `quantidade` INTEGER (> 0), `valorUnitario` Decimal(10,2), `desconto` Decimal(10,2) (def. 0 — desconto só por item); `unidade` VarChar(4) obrigatória — unidade do item naquela compra (RN020), independente de `Produtos.undProduto` |
| `CompraParcelas` | (`numero`, `modelo`, `serie`, `codForn`, `numParcela`) | → `Compras` (composta de 4 colunas), → `FormaDePagamento` | `valor` Decimal(10,2) (> 0), `dtVencimento` TimestampTz(3); parcelas próprias da compra (RN022/RN023), sem `isActive` |

### Vendas
| Tabela | PK | FKs | Campos notáveis |
|--------|----|-----|-----------------|
| `Vendas` | (`numero`, `modelo`, `serie`, `codCliente`) | → `Clientes`, → `Transportadoras` (anulável), → `CondicaoDePagamento`, `numOdS` → `OrdemDeServicos` (anulável — faturamento da OS) | `dtEmissao` obrigatória e `dtSaida` opcional (`DATE`), `frete`/`seguro`/`despesas` Decimal(10,2), `justificativaCancelamento`; único (`modelo`, `serie`, `numero`) |
| `VendaProduto` | chave da venda + `codProduto` | → `Vendas` (composta), → `Produtos` | `quantidade` (> 0), `valorUnitario`, `desconto`, `unidade` |
| `VendaServico` | chave da venda + `codServico` | → `Vendas` (composta), → `Servicos` | `quantidade` (> 0), `valorUnitario` — itens da venda de serviços (faturamento da OS); a venda tem só produtos ou só serviços |
| `VendaParcelas` | chave da venda + `numParcela` | → `Vendas` (composta), → `FormaDePagamento` | `valor` (> 0), `dtVencimento` `DATE` |

### Fiscal
| Tabela | PK | FKs | Campos notáveis |
|--------|----|-----|-----------------|
| `NFeEntradas` | (`modelo`, `numero`, `serie`, `codFornecedor`) | a própria PK → `Compras` (composta), `codFornecedor` → `Fornecedores` | NF-e de entrada **gerada com o lançamento da compra** (mesma transação), com **as mesmas chaves da compra** — exatamente uma NF-e por compra, inclusive depois de cancelada. Obrigatórios: `dhEmiNfe` (= `Compras.dtEmissao`), `fretePorConta` VarChar(20) (informado no formulário da compra); opcionais: `dhSaiNfe` (= `Compras.dtChegada`), `infoCompl` (informado no formulário da compra), `dtReciboNfe`, `dtAcessoProduto`; `justificativaCancelamento` VarChar(255) (a mesma da compra cancelada). Sem chave de acesso (`chaveAcessoNfe` removida). Transportadora, CPF/CNPJ e IE do emitente, condição e parcelas vêm da compra/fornecedor (sem colunas próprias — 3FN) |
| `ProdutoNfeEntradas` | (`modelo`, `numero`, `serie`, `codFornecedor`, `codProduto`) | → `NFeEntradas` (composta de 4 colunas), → `Produtos` | itens da nota, todos obrigatórios: `prodQtdNfe`/`prodVlrUnNfe`/`prodVlrDescNfe` (copiados da compra). Sem tributação (`prodCfopNfe`, `prodCsosnNfe`, `prodAliqIcmsNfe`, `prodAliqIpiNfe` removidos); o valor do item é calculado pelo Backend a cada leitura |
| `NFeSaidas` | (`modelo`, `numero`, `serie`, `codCliente`) | a própria PK → `Vendas` (composta) | NF-e de saída gerada com o lançamento da venda; `dhEmiNfe`, `dhSaiNfe` (opcional), `fretePorConta`, `infoCompl`, `justificativaCancelamento`; único (`modelo`, `serie`, `numero`) |
| `ProdutoNfeSaidas` | chave da nota + `codProduto` | → `NFeSaidas` (composta), → `Produtos` | `prodQtdNfe`/`prodVlrUnNfe`/`prodVlrDescNfe` copiados da venda |
| `NFSeSaidas` | (`modelo`, `numero`, `serie`, `codCliente`) | a própria PK → `Vendas` (composta) | NFS-e (nota de serviço) gerada com a venda de serviços; `dtEmissao` `DATE`, `infoCompl`, `justificativaCancelamento`; único (`modelo`, `serie`, `numero`) |
| `ServicoNfseSaidas` | chave da nota + `codServico` | → `NFSeSaidas` (composta), → `Servicos` | `quantidade`, `valorUnitario` copiados da venda |

### Acesso
| Tabela | PK | FKs | Campos notáveis |
|--------|----|-----|-----------------|
| `Users` | `codUser` | — | `perfil` VarChar(14), `email` (unique), `senha` VarChar(22) |

`Users.codUser` é referenciado como `codUser Int?` (auditoria) em todas as tabelas. A
FK formal para `Users` será ativada em EP-10 (autenticação real).

## Integridade referencial e exclusão

As regras de negócio (RN002 dos [Casos de Uso](07-casos-de-uso.md)) determinam que
**não se exclui um registro que possua dependentes**. Isso se traduz em:

- Todas as FKs criadas com `ON DELETE RESTRICT` nas migrations SQL.
- Exclusão lógica via `isActive = false` (soft delete) — preferível para preservar
  histórico fiscal e financeiro.

## Relacionamentos N:N (resumo)

| Relação | Tabela associativa | FK puras |
|---------|--------------------|----------|
| Produto ↔ Fornecedor | `ProdutoFornecedor` | ✓ |
| Produto ↔ Categoria | `ProdutoCategoria` | ✓ — produto tem ao menos uma categoria; lista gerenciada embutida no formulário de produto |
| Compra ↔ Produto | `CompraProduto` | ✓ (FK composta `numero`/`modelo`/`serie`/`codForn`) |
| NF-e ↔ Produto | `ProdutoNfeEntradas` | ✓ + quantidade/valor/desconto copiados da compra |
| NF-e ↔ Veículo | `VeiculoNfeEntradas` | ✓ |

## Scripts de seed

`/Backend/src/db/seed.ts` (com `seedCadastros.ts`, `seedCenarios.ts` e `seedHelpers.ts`) popula o
banco de forma **idempotente** — a chave natural evita duplicar — com dados para testar consulta,
edição, exclusão, cancelamento e cadastro (`npm run seed`). Ordem de dependências:

```
Paises → Estados → Cidades
Categorias → Produtos → ProdutoCategoria (N:N)
FormaDePagamento → CondicaoDePagamento → Parcelas
Fornecedores → Clientes → Veiculos → Transportadoras → ProdutoFornecedor
Cargos → Funcionarios → Servicos → Pecas (+ Produto vinculado) → Procedimentos
Compras → Vendas → OrdemDeServicos (cenários transacionais)
```

**Cadastros** trazem variações de propósito: registros com todos os campos opcionais preenchidos e
só com os obrigatórios, pessoa física × jurídica, ativos × inativos e registros **em uso** (a
exclusão é bloqueada) × **sem dependentes** (excluíveis). Estoque, custos e preço de venda do
produto são gravados só na criação — pertencem às movimentações e o seed não os reescreve.

**Cenários** (compras, vendas e OS) passam pelos próprios *services* da aplicação, então estoque,
custo médio, Contas a Pagar/Receber, NF-e/NFS-e e a situação da OS saem consistentes com as
regras vigentes. As datas são relativas a hoje (vencidas, a vencer e do dia continuam coerentes).
Cobrem: compras com juros, frete/seguro/despesas, transportadora, parcelas pagas em dia, com
atraso (multa) e antecipadas (desconto), vencidas, a vencer e cancelada; vendas equivalentes (com
e sem saída, entrada + saldo, inadimplência, cancelada); e OS aberta, com diagnóstico, aguardando
aprovação, executada, faturada (NFS-e), faturada parcialmente, entregue e cancelada.

Dados armazenados sem máscara (CEP, CPF/CNPJ, fone em dígitos puros).

## Documentos relacionados

- [Modelo de Domínio](05-modelo-de-dominio.md) — atributos e operações de cada entidade.
- [Arquitetura](02-arquitetura.md) — camada de repositórios (postgres.js).
- [Segurança](08-seguranca-e-autenticacao.md) — campos de auditoria.
- [Glossário](10-glossario.md) — termos fiscais dos campos tributários.
