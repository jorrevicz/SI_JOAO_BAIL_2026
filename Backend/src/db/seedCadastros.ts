import sql from '../lib/db';
import { Buscar, Garantir, type Valores } from './seedHelpers';

// ============================================================
// Cadastros do seed — base para testar consulta, edição, exclusão e cadastro.
//
// Cada cadastro traz variações de propósito:
//  - registros com TODOS os campos opcionais preenchidos e registros só com os obrigatórios;
//  - pessoa física × jurídica (que mudam os campos aplicáveis);
//  - registros ativos e inativos (soft delete);
//  - registros EM USO (bloqueiam a exclusão — RN002) e registros SEM dependentes (excluíveis).
// Tudo idempotente: a chave natural evita duplicar e `Garantir` corrige registros antigos.
// ============================================================

// ---------- Geografia extra ----------

export async function SeedGeograficoExtra(): Promise<void> {
  const chile = await Garantir(
    'Paises',
    'codPais',
    { sigla: 'CHL' },
    { pais: 'CHILE', ddi: '+56', moeda: 'CLP' }
  );
  // País sem estados — pode ser excluído.
  await Garantir('Paises', 'codPais', { sigla: 'PER' }, { pais: 'PERU', ddi: '+51', moeda: 'PEN' });
  // País inativo.
  await Garantir(
    'Paises',
    'codPais',
    { sigla: 'ITA' },
    { pais: 'ITALIA', ddi: '+39', moeda: 'EUR', isActive: false }
  );

  const regiaoMetropolitana = await Garantir(
    'Estados',
    'codEstado',
    { codPais: chile, uf: 'RM' },
    { estado: 'REGIÃO METROPOLITANA' }
  );
  // Estado inativo e sem cidades.
  await Garantir(
    'Estados',
    'codEstado',
    { codPais: chile, uf: 'VS' },
    { estado: 'VALPARAÍSO', isActive: false }
  );

  await Garantir(
    'Cidades',
    'codCidade',
    { codEstado: regiaoMetropolitana, cidade: 'SANTIAGO' },
    { ddd: '02' }
  );

  const [saoPaulo] = await sql`SELECT "codEstado" FROM "Estados" WHERE "uf" = 'SP' LIMIT 1`;
  const [espiritoSanto] = await sql`SELECT "codEstado" FROM "Estados" WHERE "uf" = 'ES' LIMIT 1`;

  // Cidade em uso (será de um cliente) × sem uso × inativa.
  await Garantir(
    'Cidades',
    'codCidade',
    { codEstado: saoPaulo.codEstado, cidade: 'SOROCABA' },
    { ddd: '15' }
  );
  await Garantir(
    'Cidades',
    'codCidade',
    { codEstado: saoPaulo.codEstado, cidade: 'VALINHOS' },
    { ddd: '19' }
  );
  await Garantir(
    'Cidades',
    'codCidade',
    { codEstado: saoPaulo.codEstado, cidade: 'JUNDIAÍ' },
    { ddd: '11', isActive: false }
  );
  await Garantir(
    'Cidades',
    'codCidade',
    { codEstado: espiritoSanto.codEstado, cidade: 'VITÓRIA' },
    { ddd: '27' }
  );
}

// ---------- Catálogo ----------

const CATEGORIAS_EXTRAS: { categoria: string; isActive?: boolean }[] = [
  { categoria: 'REDES E CONECTIVIDADE' },
  { categoria: 'IMPRESSORAS E SUPRIMENTOS' }, // sem produtos — excluível
  { categoria: 'GAMES E ENTRETENIMENTO', isActive: false },
];

interface ProdutoSeed {
  produto: string;
  undProduto: string;
  categorias: string[];
  // Valores do cadastro; `null` = não informado (campos opcionais do produto).
  pesoBruto: string | null;
  pesoLiq: string | null;
  custoProd: string | null;
  precoVenda: string | null;
  estoque: number | null;
  isActive?: boolean;
}

const PRODUTOS: ProdutoSeed[] = [
  {
    produto: 'NOTEBOOK DELL INSPIRON 15 CORE I5 16GB 512GB SSD',
    undProduto: 'UN',
    categorias: ['NOTEBOOKS E ULTRABOOKS'],
    pesoBruto: '2.500',
    pesoLiq: '2.100',
    custoProd: '3200.00',
    precoVenda: '4299.00',
    estoque: 15,
  },
  {
    produto: 'DESKTOP POSITIVO MASTER D570 CORE I3 8GB 240GB SSD',
    undProduto: 'UN',
    categorias: ['DESKTOPS E WORKSTATIONS'],
    pesoBruto: '6.800',
    pesoLiq: '5.900',
    custoProd: '1950.00',
    precoVenda: '2599.00',
    estoque: 8,
  },
  {
    produto: 'MOUSE LOGITECH MX MASTER 3S SEM FIO',
    undProduto: 'UN',
    categorias: ['PERIFÉRICOS'],
    pesoBruto: '0.141',
    pesoLiq: '0.100',
    custoProd: '380.00',
    precoVenda: '549.00',
    estoque: 25,
  },
  {
    produto: 'SSD KINGSTON A400 480GB SATA III',
    undProduto: 'UN',
    categorias: ['COMPONENTES'],
    pesoBruto: '0.070',
    pesoLiq: '0.055',
    custoProd: '210.00',
    precoVenda: '299.00',
    estoque: 30,
  },
  {
    produto: 'CABO HDMI 2.0 4K 1,8M',
    undProduto: 'UN',
    categorias: ['CABOS E ACESSÓRIOS'],
    pesoBruto: '0.150',
    pesoLiq: '0.120',
    custoProd: '28.00',
    precoVenda: '49.90',
    estoque: 50,
  },
  // Produto em DUAS categorias (N:N) e com tudo preenchido.
  {
    produto: 'ROTEADOR WI-FI 6 AX1800 DUAL BAND',
    undProduto: 'UN',
    categorias: ['REDES E CONECTIVIDADE', 'COMPONENTES'],
    pesoBruto: '0.450',
    pesoLiq: '0.380',
    custoProd: '260.00',
    precoVenda: '399.00',
    estoque: 20,
  },
  // Unidade diferente de UN, em duas categorias.
  {
    produto: 'CABO DE REDE CAT6 (METRO)',
    undProduto: 'MT',
    categorias: ['REDES E CONECTIVIDADE', 'CABOS E ACESSÓRIOS'],
    pesoBruto: '0.040',
    pesoLiq: '0.035',
    custoProd: '2.50',
    precoVenda: '5.00',
    estoque: 500,
  },
  // Opcionais ausentes: sem pesos e sem custo (só preço e estoque).
  {
    produto: 'SUPORTE ARTICULADO PARA MONITOR 17-32',
    undProduto: 'PC',
    categorias: ['PERIFÉRICOS'],
    pesoBruto: null,
    pesoLiq: null,
    custoProd: null,
    precoVenda: '189.90',
    estoque: 12,
  },
  // Todos os opcionais ausentes ("não informado"): não tem preço, então a venda é recusada.
  {
    produto: 'FONTE ATX 500W PARA TESTES',
    undProduto: 'UN',
    categorias: ['COMPONENTES'],
    pesoBruto: null,
    pesoLiq: null,
    custoProd: null,
    precoVenda: null,
    estoque: null,
  },
  // Estoque zerado: a venda é recusada por estoque insuficiente.
  {
    produto: 'CAPA PARA NOTEBOOK 15,6 POLEGADAS',
    undProduto: 'UN',
    categorias: ['CABOS E ACESSÓRIOS'],
    pesoBruto: '0.300',
    pesoLiq: '0.250',
    custoProd: '22.00',
    precoVenda: '69.90',
    estoque: 0,
  },
  // Sem nenhuma movimentação — pode ser excluído.
  {
    produto: 'TECLADO MECANICO GAMER RGB',
    undProduto: 'UN',
    categorias: ['PERIFÉRICOS'],
    pesoBruto: '1.100',
    pesoLiq: '0.950',
    custoProd: '180.00',
    precoVenda: '329.00',
    estoque: 10,
  },
  // Inativo.
  {
    produto: 'DESKTOP LEGADO PENTIUM DESCONTINUADO',
    undProduto: 'UN',
    categorias: ['DESKTOPS E WORKSTATIONS'],
    pesoBruto: '7.200',
    pesoLiq: '6.500',
    custoProd: '600.00',
    precoVenda: '890.00',
    estoque: 0,
    isActive: false,
  },
];

export async function SeedCatalogo(): Promise<void> {
  const categorias: Record<string, number> = {};

  for (const categoria of [
    'NOTEBOOKS E ULTRABOOKS',
    'DESKTOPS E WORKSTATIONS',
    'PERIFÉRICOS',
    'COMPONENTES',
    'CABOS E ACESSÓRIOS',
    'SOFTWARE E LICENÇAS',
  ]) {
    categorias[categoria] = await Garantir('Categorias', 'codCategoria', { categoria });
  }

  for (const { categoria, isActive } of CATEGORIAS_EXTRAS) {
    categorias[categoria] = await Garantir(
      'Categorias',
      'codCategoria',
      { categoria },
      { isActive: isActive ?? true }
    );
  }

  for (const produto of PRODUTOS) {
    const codProduto = await Garantir(
      'Produtos',
      'codProd',
      { produto: produto.produto },
      {
        undProduto: produto.undProduto,
        pesoBruto: produto.pesoBruto,
        pesoLiq: produto.pesoLiq,
        isActive: produto.isActive ?? true,
      },
      // Estoque, custo e preço pertencem às movimentações — o seed não os reescreve.
      {
        custoProd: produto.custoProd,
        precoVenda: produto.precoVenda,
        estoque: produto.estoque,
      }
    );

    // Produto ↔ Categoria é N:N — o vínculo vive na associativa.
    for (const nomeCategoria of produto.categorias) {
      await sql`
        INSERT INTO "ProdutoCategoria" ( "codProduto", "codCategoria" )
        VALUES ( ${codProduto}, ${categorias[nomeCategoria]} )
        ON CONFLICT DO NOTHING
      `;
    }
  }
}

// ---------- Financeiro ----------

interface ParcelaSeed {
  forma: string;
  percentual: string;
  dias: number;
}

interface CondicaoSeed {
  descricao: string;
  juro: string;
  multa: string;
  desconto: string;
  parcelas: ParcelaSeed[];
  isActive?: boolean;
}

// Os percentuais de cada condição somam 100 e os dias crescem (RN003–RN006).
const CONDICOES: CondicaoSeed[] = [
  {
    descricao: 'À VISTA',
    juro: '0.00',
    multa: '0.00',
    desconto: '5.00',
    parcelas: [{ forma: 'DINHEIRO', percentual: '100.00', dias: 1 }],
  },
  {
    descricao: '30 DIAS',
    juro: '1.00',
    multa: '2.00',
    desconto: '0.00',
    parcelas: [{ forma: 'BOLETO BANCÁRIO', percentual: '100.00', dias: 30 }],
  },
  {
    descricao: '30/60/90 DIAS',
    juro: '1.50',
    multa: '2.00',
    desconto: '0.00',
    parcelas: [
      { forma: 'BOLETO BANCÁRIO', percentual: '33.33', dias: 30 },
      { forma: 'BOLETO BANCÁRIO', percentual: '33.33', dias: 60 },
      { forma: 'BOLETO BANCÁRIO', percentual: '33.34', dias: 90 },
    ],
  },
  // Sem juros, formas de pagamento diferentes entre as parcelas.
  {
    descricao: '2X SEM JUROS',
    juro: '0.00',
    multa: '2.00',
    desconto: '0.00',
    parcelas: [
      { forma: 'PIX', percentual: '50.00', dias: 30 },
      { forma: 'BOLETO BANCÁRIO', percentual: '50.00', dias: 60 },
    ],
  },
  // Entrada + saldo, com multa e desconto.
  {
    descricao: 'ENTRADA + 30 DIAS',
    juro: '0.00',
    multa: '1.00',
    desconto: '3.00',
    parcelas: [
      { forma: 'PIX', percentual: '40.00', dias: 1 },
      { forma: 'BOLETO BANCÁRIO', percentual: '60.00', dias: 30 },
    ],
  },
  // Juro alto, para a Tabela Price ponderada.
  {
    descricao: '15/30/45 DIAS COM JUROS',
    juro: '2.00',
    multa: '2.00',
    desconto: '0.00',
    parcelas: [
      { forma: 'BOLETO BANCÁRIO', percentual: '33.33', dias: 15 },
      { forma: 'BOLETO BANCÁRIO', percentual: '33.33', dias: 30 },
      { forma: 'BOLETO BANCÁRIO', percentual: '33.34', dias: 45 },
    ],
  },
  // Sem uso — pode ser excluída (11 × 8,33 + 8,37 = 100).
  {
    descricao: '12X NO CARTÃO',
    juro: '0.00',
    multa: '0.00',
    desconto: '0.00',
    parcelas: Array.from({ length: 12 }, (_, indice) => ({
      forma: 'CARTÃO DE CRÉDITO',
      percentual: indice === 11 ? '8.37' : '8.33',
      dias: 30 * (indice + 1),
    })),
  },
  {
    descricao: 'CONDIÇÃO ANTIGA DESATIVADA',
    juro: '0.00',
    multa: '0.00',
    desconto: '0.00',
    parcelas: [{ forma: 'CHEQUE', percentual: '100.00', dias: 30 }],
    isActive: false,
  },
];

const FORMAS: { formaDePag: string; prazoCompensacao: number; isActive?: boolean }[] = [
  { formaDePag: 'DINHEIRO', prazoCompensacao: 0 },
  { formaDePag: 'PIX', prazoCompensacao: 0 },
  { formaDePag: 'BOLETO BANCÁRIO', prazoCompensacao: 3 },
  { formaDePag: 'CARTÃO DE CRÉDITO', prazoCompensacao: 30 },
  { formaDePag: 'CARTÃO DE DÉBITO', prazoCompensacao: 1 },
  { formaDePag: 'TRANSFERÊNCIA BANCÁRIA', prazoCompensacao: 0 },
  { formaDePag: 'CHEQUE', prazoCompensacao: 3, isActive: false },
  { formaDePag: 'CRÉDITO EM LOJA', prazoCompensacao: 0 }, // sem uso — excluível
];

export async function SeedFinanceiro(): Promise<void> {
  const formas: Record<string, number> = {};

  for (const forma of FORMAS) {
    formas[forma.formaDePag] = await Garantir(
      'FormaDePagamento',
      'codFormaDePag',
      { formaDePag: forma.formaDePag },
      { prazoCompensacao: forma.prazoCompensacao, isActive: forma.isActive ?? true }
    );
  }

  for (const condicao of CONDICOES) {
    const codCondDePag = await Garantir(
      'CondicaoDePagamento',
      'codCondDePag',
      { descricao: condicao.descricao },
      {
        juroCondPag: condicao.juro,
        multaCondPag: condicao.multa,
        descontoCondPag: condicao.desconto,
        isActive: condicao.isActive ?? true,
      }
    );

    for (const [indice, parcela] of condicao.parcelas.entries()) {
      await Garantir(
        'Parcelas',
        'numParcela',
        { codCondDePag, numParcela: indice + 1 },
        {
          codFormaDePag: formas[parcela.forma],
          percentual: parcela.percentual,
          numDias: parcela.dias,
        }
      );
    }
  }
}

// ---------- Parceiros ----------

const FORNECEDORES: Valores[] = [
  // PJ completo (todos os opcionais preenchidos).
  {
    fornecedor: 'TECHDISTRIB INFORMÁTICA LTDA',
    nomeFantasia: 'TECHDISTRIB',
    tipoPessoa: 'JURIDICA',
    cidade: 'SÃO PAULO',
    condicao: 'À VISTA',
    enderecoForn: 'AV. PAULISTA',
    numeroForn: 726,
    bairroForn: 'BELA VISTA',
    cepForn: '01310100',
    foneForn: '5511933331111',
    foneFixo: '551133331111',
    email: 'contato@techdistrib.com.br',
    cpfCnpjForn: '12345678000190',
    inscEstSubTrib: '111111111111',
    dtFundacao: '2005-03-15',
  },
  {
    fornecedor: 'INFOSUL DISTRIBUIDORA DE TI EIRELI',
    nomeFantasia: 'INFOSUL TI',
    tipoPessoa: 'JURIDICA',
    cidade: 'CURITIBA',
    condicao: '30 DIAS',
    enderecoForn: 'RUA XV DE NOVEMBRO',
    numeroForn: 1000,
    bairroForn: 'CENTRO',
    cepForn: '80060000',
    foneForn: '554122229999',
    foneFixo: '554122229999',
    email: 'vendas@infosulti.com.br',
    cpfCnpjForn: '98765432000110',
    inscEstSubTrib: '222222222222',
    dtFundacao: '2011-08-22',
  },
  // Pessoa física completa (campos de PF; sem inscrição nem fundação).
  {
    fornecedor: 'MARCOS ANTÔNIO PEREIRA',
    tipoPessoa: 'FISICA',
    cidade: 'CAMPINAS',
    condicao: '2X SEM JUROS',
    enderecoForn: 'RUA DOS IPÊS',
    numeroForn: 88,
    bairroForn: 'JARDIM EUROPA',
    cepForn: '13015000',
    foneForn: '5519988776655',
    foneFixo: '551932221111',
    email: 'marcos.pereira@email.com',
    cpfCnpjForn: '39053344705',
    apelido: 'MARQUINHOS',
    rg: '234567890',
    dtNascimento: '1979-06-30',
    genero: 'MASCULINO',
  },
  // PJ só com os obrigatórios (sem fantasia, endereço, inscrição, fixo nem fundação).
  {
    fornecedor: 'COMERCIAL NORTE ELETRÔNICOS LTDA',
    tipoPessoa: 'JURIDICA',
    cidade: 'BELÉM',
    condicao: '15/30/45 DIAS COM JUROS',
    cepForn: '66010000',
    foneForn: '5591988001122',
    email: 'financeiro@comercialnorte.com.br',
    cpfCnpjForn: '45997418000153',
  },
  // Sem compras — pode ser excluído.
  {
    fornecedor: 'ATACADO SUL PERIFÉRICOS LTDA',
    nomeFantasia: 'ATACADO SUL',
    tipoPessoa: 'JURIDICA',
    cidade: 'PORTO ALEGRE',
    condicao: '30/60/90 DIAS',
    enderecoForn: 'AV. FARRAPOS',
    numeroForn: 2500,
    bairroForn: 'SÃO GERALDO',
    cepForn: '90220000',
    foneForn: '5551999887766',
    email: 'comercial@atacadosul.com.br',
    cpfCnpjForn: '31245678000122',
    dtFundacao: '2015-01-20',
  },
  // Inativo.
  {
    fornecedor: 'DISTRIBUIDORA EXTINTA ME',
    tipoPessoa: 'JURIDICA',
    cidade: 'SALVADOR',
    condicao: 'À VISTA',
    cepForn: '40010000',
    foneForn: '5571988112233',
    email: 'extinta@email.com',
    cpfCnpjForn: '77888999000166',
    isActive: false,
  },
];

const CLIENTES: Valores[] = [
  // PF — usada nas OS e vendas de exemplo.
  {
    cliente: 'ANA PAULA LIMA',
    tipoPessoa: 'FISICA',
    cidade: 'RIO DE JANEIRO',
    condicao: 'À VISTA',
    enderecoCl: 'RUA DAS FLORES',
    numeroCl: 45,
    bairroCl: 'TIJUCA',
    cepCl: '20511120',
    foneCl: '5521988887777',
    foneFixo: '552133334444',
    email: 'ana.lima@email.com',
    cpfCnpjCl: '52998224725',
    apelido: 'ANA',
    rg: '123456789',
    dtNascimento: '1992-04-18',
    genero: 'FEMININO',
  },
  {
    cliente: 'CARLOS EDUARDO SANTOS',
    tipoPessoa: 'FISICA',
    cidade: 'SÃO PAULO',
    condicao: '30 DIAS',
    enderecoCl: 'AV. PAULISTA',
    numeroCl: 1500,
    bairroCl: 'BELA VISTA',
    cepCl: '01310100',
    foneCl: '5511977776666',
    foneFixo: '551133335555',
    email: 'carlos.santos@email.com',
    cpfCnpjCl: '11144477735',
    apelido: 'CADU',
    rg: '987654321',
    dtNascimento: '1985-11-02',
    genero: 'MASCULINO',
  },
  // PJ completa (fantasia, fundação e inscrição preenchidas).
  {
    cliente: 'TECNOLOGIA E SOLUÇÕES BRASIL LTDA',
    tipoPessoa: 'JURIDICA',
    cidade: 'BELO HORIZONTE',
    condicao: '30/60/90 DIAS',
    enderecoCl: 'AV. AFONSO PENA',
    numeroCl: 3000,
    bairroCl: 'FUNCIONÁRIOS',
    cepCl: '30130009',
    foneCl: '5531988776655',
    foneFixo: '553133221100',
    email: 'compras@tecbrasil.com.br',
    cpfCnpjCl: '11222333000181',
    nomeFantasia: 'TECBRASIL',
    dtFundacao: '2010-02-10',
    inscEstClSubTrib: '123456789012',
  },
  // PJ só com obrigatórios (sem endereço, fantasia, fundação, inscrição nem fixo).
  {
    cliente: 'PADARIA PÃO QUENTE ME',
    tipoPessoa: 'JURIDICA',
    cidade: 'CURITIBA',
    condicao: 'À VISTA',
    cepCl: '80010000',
    foneCl: '5541988990011',
    email: 'contato@paoquente.com.br',
    cpfCnpjCl: '22333444000155',
  },
  // PF só com obrigatórios (sem apelido, RG, nascimento, gênero, fixo nem endereço).
  {
    cliente: 'FERNANDA ROCHA MELLO',
    tipoPessoa: 'FISICA',
    cidade: 'PORTO ALEGRE',
    condicao: 'ENTRADA + 30 DIAS',
    cepCl: '90010000',
    foneCl: '5551988112233',
    email: 'fernanda.mello@email.com',
    cpfCnpjCl: '86288366757',
  },
  // PF com gênero "OUTRO" e condição parcelada.
  {
    cliente: 'GABRIEL TORRES NUNES',
    tipoPessoa: 'FISICA',
    cidade: 'SOROCABA',
    condicao: '2X SEM JUROS',
    enderecoCl: 'RUA DAS ACÁCIAS',
    numeroCl: 12,
    bairroCl: 'JARDIM SIMUS',
    cepCl: '18040000',
    foneCl: '5515988334455',
    email: 'gabriel.nunes@email.com',
    cpfCnpjCl: '71428793860',
    apelido: 'GABI',
    rg: '445566778',
    dtNascimento: '1998-09-09',
    genero: 'OUTRO',
  },
  // Sem nenhum movimento — pode ser excluído.
  {
    cliente: 'LUCIANA MARTINS PRADO',
    tipoPessoa: 'FISICA',
    cidade: 'FLORIANÓPOLIS',
    condicao: 'À VISTA',
    cepCl: '88010000',
    foneCl: '5548988776600',
    email: 'luciana.prado@email.com',
    cpfCnpjCl: '27648570938',
  },
  // Inativo.
  {
    cliente: 'CLIENTE ANTIGO DESATIVADO',
    tipoPessoa: 'FISICA',
    cidade: 'RECIFE',
    condicao: 'À VISTA',
    cepCl: '50010000',
    foneCl: '5581988001100',
    email: 'antigo@email.com',
    cpfCnpjCl: '64985210373',
    isActive: false,
  },
];

const VEICULOS: Valores[] = [
  // Completo.
  {
    placaVeiculo: 'ABC1234',
    modeloVeiculo: 'FIORINO FURGÃO 1.3',
    marca: 'FIAT',
    placaMercoSul: 'ABC1G34',
    codAntt: '00000001',
    uf: 'SP',
  },
  {
    placaVeiculo: 'DEF5678',
    modeloVeiculo: 'SPRINTER 415 CDI',
    marca: 'MERCEDES-BENZ',
    placaMercoSul: 'DEF5H78',
    codAntt: '000000123',
    uf: 'PR',
  },
  // Só obrigatórios (sem estado nem placa Mercosul), ANTT com 9 dígitos.
  {
    placaVeiculo: 'GHI9012',
    modeloVeiculo: 'DAILY 35S14',
    marca: 'IVECO',
    codAntt: '123456789',
  },
  // Sem transportadora — pode ser excluído.
  {
    placaVeiculo: 'MNO7890',
    modeloVeiculo: 'MASTER FURGÃO',
    marca: 'RENAULT',
    codAntt: '00004567',
    uf: 'MG',
  },
  // Inativo.
  {
    placaVeiculo: 'JKL3456',
    modeloVeiculo: 'KOMBI STANDARD',
    marca: 'VOLKSWAGEN',
    codAntt: '00009999',
    isActive: false,
  },
];

const TRANSPORTADORAS: Valores[] = [
  // PJ completa, com veículo.
  {
    transportadora: 'EXPRESSO RÁPIDO CARGAS LTDA',
    nomeFantasia: 'EXPRESSO RÁPIDO',
    tipoPessoa: 'JURIDICA',
    cidade: 'SÃO PAULO',
    placa: 'ABC1234',
    enderecoTransp: 'RUA DOS CAMINHÕES',
    numeroTransp: 300,
    bairroTransp: 'VILA LEOPOLDINA',
    cepTransp: '05314000',
    foneTransp: '5511944443333',
    foneFixo: '551133336666',
    email: 'operacao@expressorapido.com.br',
    cpfCnpjTransp: '55555555000155',
    inscEstTranspSubTrib: '333333333333',
    dtFundacao: '2008-05-05',
  },
  {
    transportadora: 'LOGÍSTICA VELOZ TRANSPORTES LTDA',
    nomeFantasia: 'VELOZ LOG',
    tipoPessoa: 'JURIDICA',
    cidade: 'CURITIBA',
    placa: 'DEF5678',
    enderecoTransp: 'AV. DAS INDÚSTRIAS',
    numeroTransp: 1200,
    bairroTransp: 'CIDADE INDUSTRIAL',
    cepTransp: '81170000',
    foneTransp: '5541977665544',
    email: 'contato@velozlog.com.br',
    cpfCnpjTransp: '66777888000144',
    dtFundacao: '2012-11-30',
  },
  // PF autônomo (sem inscrição nem fundação), sem veículo cadastrado.
  {
    transportadora: 'JOSÉ ROBERTO CARRETO',
    tipoPessoa: 'FISICA',
    cidade: 'CAMPINAS',
    cepTransp: '13010000',
    foneTransp: '5519977112233',
    email: 'jose.carreto@email.com',
    cpfCnpjTransp: '15350946056',
    apelido: 'ZÉ CARRETO',
    rg: '556677889',
    dtNascimento: '1975-03-12',
    genero: 'MASCULINO',
  },
  // PJ só com obrigatórios e sem veículo — pode ser excluída.
  {
    transportadora: 'ENTREGAS RÁPIDAS CENTRO ME',
    tipoPessoa: 'JURIDICA',
    cidade: 'BELO HORIZONTE',
    cepTransp: '30110000',
    foneTransp: '5531977889900',
    email: 'entregas@centro.com.br',
    cpfCnpjTransp: '88999000000133',
  },
  // Inativa.
  {
    transportadora: 'TRANSPORTES ENCERRADOS LTDA',
    tipoPessoa: 'JURIDICA',
    cidade: 'SALVADOR',
    placa: 'JKL3456',
    cepTransp: '40020000',
    foneTransp: '5571977001122',
    email: 'encerrada@email.com',
    cpfCnpjTransp: '99000111000122',
    isActive: false,
  },
];

// Separa do dicionário os campos que não são colunas (cidade/condição/placa/uf viram FKs).
function SemReferencias(valores: Valores, ...referencias: string[]): Valores {
  return Object.fromEntries(
    Object.entries(valores).filter(([coluna]) => !referencias.includes(coluna))
  );
}

// Colunas opcionais que não vierem no registro são gravadas como NULL, para que reexecutar o
// seed também limpe o que uma versão antiga tenha preenchido.
function ComNulos(valores: Valores, opcionais: string[]): Valores {
  return { ...Object.fromEntries(opcionais.map((coluna) => [coluna, null])), ...valores };
}

const OPCIONAIS_PESSOA = [
  'nomeFantasia',
  'apelido',
  'rg',
  'dtNascimento',
  'dtFundacao',
  'genero',
  'foneFixo',
];

export async function SeedParceiros(): Promise<void> {
  const cidade = (nome: string) => Buscar('Cidades', 'codCidade', 'cidade', nome);
  const condicao = (descricao: string) =>
    Buscar('CondicaoDePagamento', 'codCondDePag', 'descricao', descricao);

  for (const fornecedor of FORNECEDORES) {
    await Garantir(
      'Fornecedores',
      'codForn',
      { cpfCnpjForn: fornecedor.cpfCnpjForn },
      {
        ...ComNulos(SemReferencias(fornecedor, 'cidade', 'condicao', 'cpfCnpjForn'), [
          ...OPCIONAIS_PESSOA,
          'enderecoForn',
          'numeroForn',
          'bairroForn',
          'inscEstSubTrib',
        ]),
        codCidade: await cidade(String(fornecedor.cidade)),
        codCondDePag: await condicao(String(fornecedor.condicao)),
        isActive: fornecedor.isActive ?? true,
      }
    );
  }

  for (const cliente of CLIENTES) {
    await Garantir(
      'Clientes',
      'codCliente',
      { cliente: cliente.cliente },
      {
        ...ComNulos(SemReferencias(cliente, 'cidade', 'condicao', 'cliente'), [
          ...OPCIONAIS_PESSOA,
          'enderecoCl',
          'numeroCl',
          'bairroCl',
          'inscEstClSubTrib',
        ]),
        codCidade: await cidade(String(cliente.cidade)),
        codCondDePag: await condicao(String(cliente.condicao)),
        isActive: cliente.isActive ?? true,
      }
    );
  }

  const veiculos: Record<string, number> = {};

  for (const veiculo of VEICULOS) {
    const codEstado = veiculo.uf
      ? await Buscar('Estados', 'codEstado', 'uf', String(veiculo.uf))
      : null;

    veiculos[String(veiculo.placaVeiculo)] = await Garantir(
      'Veiculos',
      'codVeiculo',
      { placaVeiculo: veiculo.placaVeiculo },
      {
        ...ComNulos(SemReferencias(veiculo, 'uf', 'placaVeiculo'), ['placaMercoSul']),
        codEstado,
        isActive: veiculo.isActive ?? true,
      }
    );
  }

  for (const transportadora of TRANSPORTADORAS) {
    await Garantir(
      'Transportadoras',
      'codTransp',
      { cpfCnpjTransp: transportadora.cpfCnpjTransp },
      {
        ...ComNulos(SemReferencias(transportadora, 'cidade', 'placa', 'cpfCnpjTransp'), [
          ...OPCIONAIS_PESSOA,
          'enderecoTransp',
          'numeroTransp',
          'bairroTransp',
          'inscEstTranspSubTrib',
        ]),
        codCidade: await cidade(String(transportadora.cidade)),
        codVeiculo: transportadora.placa ? veiculos[String(transportadora.placa)] : null,
        isActive: transportadora.isActive ?? true,
      }
    );
  }

  // Produto ↔ Fornecedor (N:N).
  const vinculos: [string, string][] = [
    ['NOTEBOOK DELL INSPIRON 15 CORE I5 16GB 512GB SSD', '12345678000190'],
    ['MOUSE LOGITECH MX MASTER 3S SEM FIO', '12345678000190'],
    ['SSD KINGSTON A400 480GB SATA III', '12345678000190'],
    ['ROTEADOR WI-FI 6 AX1800 DUAL BAND', '98765432000110'],
    ['CABO DE REDE CAT6 (METRO)', '98765432000110'],
    ['CABO HDMI 2.0 4K 1,8M', '98765432000110'],
    ['SUPORTE ARTICULADO PARA MONITOR 17-32', '45997418000153'],
  ];

  for (const [produto, cnpj] of vinculos) {
    await sql`
      INSERT INTO "ProdutoFornecedor" ( "codProd", "codForn" )
      VALUES (
        ${await Buscar('Produtos', 'codProd', 'produto', produto)},
        ${await Buscar('Fornecedores', 'codForn', 'cpfCnpjForn', cnpj)}
      )
      ON CONFLICT DO NOTHING
    `;
  }
}

// ---------- Atendimento: cargos, funcionários, serviços, peças, procedimentos ----------

export async function SeedAtendimento(): Promise<void> {
  const cargos: Record<string, number> = {};

  for (const { cargo, isActive } of [
    { cargo: 'TÉCNICO' },
    { cargo: 'ATENDENTE' },
    { cargo: 'GERENTE' },
    { cargo: 'ESTAGIÁRIO' }, // sem funcionários — excluível
    { cargo: 'AUXILIAR', isActive: false },
  ] as { cargo: string; isActive?: boolean }[]) {
    cargos[cargo] = await Garantir('Cargos', 'codCargo', { cargo }, { isActive: isActive ?? true });
  }

  const funcionarios: {
    funcionario: string;
    fone: string;
    cargo: string;
    cidade: string;
    isActive?: boolean;
  }[] = [
    {
      funcionario: 'ROBERTO ALVES SILVA',
      fone: '5511988881111',
      cargo: 'TÉCNICO',
      cidade: 'SÃO PAULO',
    },
    {
      funcionario: 'MARIANA COSTA FERREIRA',
      fone: '5511988882222',
      cargo: 'TÉCNICO',
      cidade: 'SÃO PAULO',
    },
    {
      funcionario: 'JULIANA PEREIRA DIAS',
      fone: '5511988883333',
      cargo: 'ATENDENTE',
      cidade: 'SÃO PAULO',
    },
    {
      funcionario: 'CARLA MENDES SOUZA',
      fone: '5519988884444',
      cargo: 'TÉCNICO',
      cidade: 'CAMPINAS',
    },
    {
      funcionario: 'PEDRO HENRIQUE LOPES',
      fone: '5521988885555',
      cargo: 'ATENDENTE',
      cidade: 'RIO DE JANEIRO',
    },
    {
      funcionario: 'AMANDA TEIXEIRA GOMES',
      fone: '5511988886666',
      cargo: 'GERENTE',
      cidade: 'SÃO PAULO',
    },
    {
      funcionario: 'FÁBIO RIBEIRO ANDRADE',
      fone: '5511988887777',
      cargo: 'TÉCNICO',
      cidade: 'SÃO PAULO',
      isActive: false,
    },
  ];

  for (const funcionario of funcionarios) {
    await Garantir(
      'Funcionarios',
      'codFuncionario',
      { funcionario: funcionario.funcionario },
      {
        funcFone: funcionario.fone,
        codCargo: cargos[funcionario.cargo],
        codCidade: await Buscar('Cidades', 'codCidade', 'cidade', funcionario.cidade),
        isActive: funcionario.isActive ?? true,
      }
    );
  }

  // Catálogo só com descrição e valor; o técnico é escolhido a cada execução.
  const servicos: { servico: string; valor: string; isActive?: boolean }[] = [
    { servico: 'FORMATAÇÃO E INSTALAÇÃO DE SISTEMA OPERACIONAL', valor: '120.00' },
    { servico: 'TROCA DE TELA DE NOTEBOOK', valor: '180.00' },
    { servico: 'LIMPEZA INTERNA E TROCA DE PASTA TÉRMICA', valor: '90.00' },
    { servico: 'INSTALAÇÃO DE REDE WI-FI', valor: '150.00' },
    { servico: 'REMOÇÃO DE VÍRUS E MALWARE', valor: '100.00' },
    { servico: 'BACKUP E MIGRAÇÃO DE DADOS', valor: '130.00' },
    { servico: 'CONFIGURAÇÃO DE IMPRESSORA', valor: '60.00' }, // sem uso — excluível
    { servico: 'SERVIÇO DESCONTINUADO', valor: '50.00', isActive: false },
  ];

  for (const servico of servicos) {
    await Garantir(
      'Servicos',
      'codServico',
      { servico: servico.servico },
      { valor: servico.valor, isActive: servico.isActive ?? true }
    );
  }

  // Cada peça é vendida (no faturamento da OS) como o produto vinculado de mesmo nome.
  const pecas: { peca: string; precoVenda: string; estoque: number; isActive?: boolean }[] = [
    { peca: 'TELA NOTEBOOK 15.6"', precoVenda: '450.00', estoque: 10 },
    { peca: 'BATERIA DE NOTEBOOK', precoVenda: '280.00', estoque: 10 },
    { peca: 'MEMÓRIA RAM 8GB DDR4', precoVenda: '220.00', estoque: 10 },
    { peca: 'PASTA TÉRMICA', precoVenda: '35.00', estoque: 10 },
    { peca: 'TECLADO ABNT2', precoVenda: '160.00', estoque: 6 },
    { peca: 'FONTE CARREGADOR 65W', precoVenda: '140.00', estoque: 8 },
    { peca: 'COOLER PROCESSADOR', precoVenda: '75.00', estoque: 0 }, // sem estoque
    { peca: 'DOBRADIÇA DE TELA', precoVenda: '45.00', estoque: 5 }, // sem uso — excluível
    { peca: 'PEÇA DESCONTINUADA', precoVenda: '30.00', estoque: 0, isActive: false },
  ];

  for (const peca of pecas) {
    const codProduto = await Garantir(
      'Produtos',
      'codProd',
      { produto: peca.peca },
      { isActive: peca.isActive ?? true },
      { undProduto: 'UN', precoVenda: peca.precoVenda, estoque: peca.estoque }
    );

    await Garantir(
      'Pecas',
      'codPeca',
      { peca: peca.peca },
      { codProduto, isActive: peca.isActive ?? true }
    );
  }

  // Checklist padrão: a OS aberta herda os procedimentos ativos, na ordem do cadastro.
  const procedimentos: { procedimento: string; isActive?: boolean }[] = [
    { procedimento: 'TESTE DE INICIALIZAÇÃO' },
    { procedimento: 'TESTE DE TECLADO E TOUCHPAD' },
    { procedimento: 'TESTE DE TELA E VÍDEO' },
    { procedimento: 'LIMPEZA EXTERNA E INTERNA' },
    { procedimento: 'TESTE DE CONECTIVIDADE WI-FI' },
    { procedimento: 'TESTE DE ÁUDIO E PORTAS USB' },
    { procedimento: 'TESTE DE UNIDADE ÓPTICA DESCONTINUADO', isActive: false },
  ];

  for (const { procedimento, isActive } of procedimentos) {
    const [proximo] = await sql`SELECT COALESCE(MAX("ordem"), 0) + 1 AS ordem FROM "Procedimentos"`;

    await Garantir(
      'Procedimentos',
      'codProcedimento',
      { procedimento },
      { isActive: isActive ?? true },
      { ordem: Number(proximo.ordem) }
    );
  }
}
