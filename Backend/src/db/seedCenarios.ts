import sql from '../lib/db';
import { ComprasService } from '../modules/compras/compras.service';
import { createCompraSchema } from '../modules/compras/compras.schema';
import { ContasPagamentoService } from '../modules/contas-pagamento/contasPagamento.service';
import { ContasReceberService } from '../modules/contas-receber/contasReceber.service';
import { VendasService } from '../modules/vendas/vendas.service';
import { createVendaSchema } from '../modules/vendas/vendas.schema';
import { OrdensServicoService } from '../modules/ordens-servico/ordensServico.service';
import { FaturamentoOSService } from '../modules/faturamento-os/faturamentoOS.service';
import { faturarOSSchema } from '../modules/faturamento-os/faturamentoOS.schema';
import { CalcularCompra } from '../modules/compras/compras.calculo';
import type { FretePorConta } from '../modules/notas-fiscais/notasFiscais.schema';
import { Buscar, CODIGO_USUARIO, DiaRelativo } from './seedHelpers';

// ============================================================
// Cenários transacionais do seed: compras, vendas e ordens de serviço em estágios
// diferentes (aberta, em diagnóstico, aguardando aprovação, executada, faturada, entregue,
// cancelada; contas pagas, a vencer, vencidas, com multa e com desconto).
//
// Tudo passa pelos próprios services da aplicação — o mesmo caminho dos endpoints —, então
// estoque, custo médio, Contas a Pagar/Receber, NF-e/NFS-e e situação da OS saem consistentes
// com as regras vigentes, sem repetir cálculo aqui. Cada cenário é idempotente: um documento
// que já existe não é recriado e os passos seguintes (baixa, cancelamento…) só rodam se ainda
// estiverem pendentes.
// ============================================================

const comprasService = new ComprasService();
const contasPagamentoService = new ContasPagamentoService();
const vendasService = new VendasService();
const contasReceberService = new ContasReceberService();
const ordensService = new OrdensServicoService();
const faturamentoService = new FaturamentoOSService();

const MODELO = '55';
const SERIE = '01';

const codigoProduto = (nome: string) => Buscar('Produtos', 'codProd', 'produto', nome);
const codigoFornecedor = (cnpj: string) => Buscar('Fornecedores', 'codForn', 'cpfCnpjForn', cnpj);
const codigoCliente = (nome: string) => Buscar('Clientes', 'codCliente', 'cliente', nome);
const codigoCondicao = (descricao: string) =>
  Buscar('CondicaoDePagamento', 'codCondDePag', 'descricao', descricao);
const codigoTransportadora = (cnpj: string) =>
  Buscar('Transportadoras', 'codTransp', 'cpfCnpjTransp', cnpj);

/**
 * O seed não reescreve o estoque dos produtos (ele pertence às movimentações), mas uma venda
 * ou um faturamento de OS só passa com saldo. Em banco que já teve uso o saldo pode ter
 * acabado; aqui o saldo é reposto, só quando falta, antes de lançar o documento.
 */
async function GarantirSaldo(codProduto: number, quantidade: number): Promise<void> {
  await sql`
    UPDATE "Produtos" SET "estoque" = ${quantidade}
    WHERE "codProd" = ${codProduto} AND COALESCE("estoque", 0) < ${quantidade}
  `;
}

// ---------- Compras ----------

interface BaixaCenario {
  parcela: number;
  // Dia da baixa relativo a hoje (0 = hoje, -5 = cinco dias atrás).
  dia: number;
}

interface CompraCenario {
  numero: string;
  fornecedor: string; // CPF/CNPJ
  condicao: string;
  emissao: number; // dias relativos a hoje (negativo)
  diasAteChegada: number;
  frete: string;
  seguro: string;
  despesas: string;
  transportadora?: string; // CNPJ
  itens: {
    produto: string;
    quantidade: number;
    valorUnitario: string;
    desconto: string;
    unidade: string;
  }[];
  fretePorConta: FretePorConta;
  infoCompl?: string;
  baixas?: BaixaCenario[];
  cancelar?: string;
}

const COMPRAS: CompraCenario[] = [
  // Três parcelas com juros (Tabela Price), transportadora e frete/seguro/despesas; a 1ª foi
  // paga com atraso (multa), a 2ª e a 3ª seguem em aberto.
  {
    numero: '000000201',
    fornecedor: '98765432000110',
    condicao: '30/60/90 DIAS',
    emissao: -45,
    diasAteChegada: 3,
    frete: '85.50',
    seguro: '30.00',
    despesas: '12.90',
    transportadora: '55555555000155',
    itens: [
      {
        produto: 'NOTEBOOK DELL INSPIRON 15 CORE I5 16GB 512GB SSD',
        quantidade: 3,
        valorUnitario: '3150.00',
        desconto: '150.00',
        unidade: 'UN',
      },
      {
        produto: 'CABO HDMI 2.0 4K 1,8M',
        quantidade: 20,
        valorUnitario: '27.50',
        desconto: '0.00',
        unidade: 'UN',
      },
    ],
    fretePorConta: 'Emitente',
    infoCompl: 'ENTREGA AGENDADA PARA O PERÍODO DA MANHÃ.',
    baixas: [{ parcela: 1, dia: -10 }],
  },
  // Fornecedor pessoa física, sem frete/seguro/despesas, sem transportadora nem observação;
  // a 1ª parcela (ainda a vencer) foi paga antecipadamente.
  {
    numero: '000000202',
    fornecedor: '39053344705',
    condicao: '2X SEM JUROS',
    emissao: -20,
    diasAteChegada: 1,
    frete: '0.00',
    seguro: '0.00',
    despesas: '0.00',
    itens: [
      {
        produto: 'SSD KINGSTON A400 480GB SATA III',
        quantidade: 10,
        valorUnitario: '205.00',
        desconto: '0.00',
        unidade: 'UN',
      },
    ],
    fretePorConta: 'Sem frete',
    baixas: [{ parcela: 1, dia: -2 }],
  },
  // À vista paga antes do vencimento: a condição concede 5% de desconto.
  {
    numero: '000000203',
    fornecedor: '12345678000190',
    condicao: 'À VISTA',
    emissao: -8,
    diasAteChegada: 0,
    frete: '40.00',
    seguro: '0.00',
    despesas: '0.00',
    itens: [
      {
        produto: 'MOUSE LOGITECH MX MASTER 3S SEM FIO',
        quantidade: 4,
        valorUnitario: '372.00',
        desconto: '0.00',
        unidade: 'UN',
      },
      {
        produto: 'ROTEADOR WI-FI 6 AX1800 DUAL BAND',
        quantidade: 6,
        valorUnitario: '255.00',
        desconto: '30.00',
        unidade: 'UN',
      },
    ],
    fretePorConta: 'Terceiros',
    baixas: [{ parcela: 1, dia: -8 }],
  },
  // Juros de 2%, unidades diferentes de UN; 1ª parcela paga em dia, 2ª vencida, 3ª a vencer.
  {
    numero: '000000204',
    fornecedor: '45997418000153',
    condicao: '15/30/45 DIAS COM JUROS',
    emissao: -35,
    diasAteChegada: 5,
    frete: '120.00',
    seguro: '45.00',
    despesas: '20.00',
    transportadora: '66777888000144',
    itens: [
      {
        produto: 'CABO DE REDE CAT6 (METRO)',
        quantidade: 300,
        valorUnitario: '2.40',
        desconto: '0.15',
        unidade: 'MT',
      },
      {
        produto: 'SUPORTE ARTICULADO PARA MONITOR 17-32',
        quantidade: 10,
        valorUnitario: '95.00',
        desconto: '0.00',
        unidade: 'PC',
      },
    ],
    fretePorConta: 'Destinatário',
    infoCompl: 'MERCADORIA SUJEITA A CONFERÊNCIA NO RECEBIMENTO.',
    baixas: [{ parcela: 1, dia: -20 }],
  },
  // Compra cancelada: estoque estornado, contas e NF-e cancelados.
  {
    numero: '000000205',
    fornecedor: '98765432000110',
    condicao: '30 DIAS',
    emissao: -12,
    diasAteChegada: 2,
    frete: '0.00',
    seguro: '0.00',
    despesas: '0.00',
    itens: [
      {
        produto: 'CABO HDMI 2.0 4K 1,8M',
        quantidade: 10,
        valorUnitario: '26.00',
        desconto: '0.00',
        unidade: 'UN',
      },
    ],
    fretePorConta: 'Próprio remetente',
    cancelar: 'NOTA LANÇADA COM QUANTIDADE ERRADA — COMPRA REFEITA.',
  },
  // Compra antiga: 1ª parcela paga com 2 dias de atraso, 2ª paga no dia, 3ª vence hoje.
  {
    numero: '000000206',
    fornecedor: '12345678000190',
    condicao: '30/60/90 DIAS',
    emissao: -90,
    diasAteChegada: 4,
    frete: '0.00',
    seguro: '0.00',
    despesas: '0.00',
    itens: [
      {
        produto: 'DESKTOP POSITIVO MASTER D570 CORE I3 8GB 240GB SSD',
        quantidade: 2,
        valorUnitario: '1900.00',
        desconto: '0.00',
        unidade: 'UN',
      },
    ],
    fretePorConta: 'Próprio destinatário',
    baixas: [
      { parcela: 1, dia: -58 },
      { parcela: 2, dia: -30 },
    ],
  },
];

async function LancarCompra(cenario: CompraCenario): Promise<void> {
  const codForn = await codigoFornecedor(cenario.fornecedor);
  const chave = { numero: cenario.numero, modelo: MODELO, serie: SERIE, codForn };

  const [existente] = await sql`
    SELECT "isActive" FROM "Compras"
    WHERE "numero" = ${chave.numero} AND "modelo" = ${chave.modelo}
      AND "serie" = ${chave.serie} AND "codForn" = ${chave.codForn}
  `;

  if (!existente) {
    const itens = await Promise.all(
      cenario.itens.map(async ({ produto, ...item }) => ({
        codProduto: await codigoProduto(produto),
        ...item,
      }))
    );
    const dtEmissao = DiaRelativo(cenario.emissao);
    const codCondDePag = await codigoCondicao(cenario.condicao);
    const { parcelas } = await comprasService.GerarParcelas({
      codCondDePag,
      dtEmissao,
      frete: cenario.frete,
      seguro: cenario.seguro,
      despesas: cenario.despesas,
      itens: itens.map(({ unidade: _unidade, ...item }) => item),
    });

    await comprasService.CreateCompra(
      createCompraSchema.parse({
        ...chave,
        codTransp: cenario.transportadora
          ? await codigoTransportadora(cenario.transportadora)
          : null,
        codCondDePag,
        dtEmissao,
        dtChegada: DiaRelativo(cenario.emissao + cenario.diasAteChegada),
        frete: cenario.frete,
        seguro: cenario.seguro,
        despesas: cenario.despesas,
        itens,
        parcelas,
        fretePorConta: cenario.fretePorConta,
        infoCompl: cenario.infoCompl ?? null,
      }),
      CODIGO_USUARIO
    );
  }

  for (const baixa of cenario.baixas ?? []) {
    const [conta] = await sql`
      SELECT "isActive", "dtBaixa" FROM "ContasAPagar"
      WHERE "numero" = ${chave.numero} AND "modelo" = ${chave.modelo} AND "serie" = ${chave.serie}
        AND "codFornecedor" = ${codForn} AND "parcela" = ${baixa.parcela}
    `;

    if (conta?.isActive && !conta.dtBaixa) {
      await contasPagamentoService.BaixarConta(
        { ...chave, codFornecedor: codForn, parcela: baixa.parcela },
        DiaRelativo(baixa.dia),
        CODIGO_USUARIO
      );
    }
  }

  if (cenario.cancelar) {
    const [compra] = await sql`
      SELECT "isActive" FROM "Compras"
      WHERE "numero" = ${chave.numero} AND "modelo" = ${chave.modelo}
        AND "serie" = ${chave.serie} AND "codForn" = ${chave.codForn}
    `;

    if (compra.isActive) {
      await comprasService.CancelarCompra(chave, cenario.cancelar, CODIGO_USUARIO);
    }
  }
}

/**
 * A compra 000000101 vem de versões antigas do seed, que a gravava direto (sem gerar a Conta a
 * Pagar da parcela). Completa o que faltou, pelo mesmo serviço do lançamento, para que ela se
 * comporte como as demais (baixa e cancelamento). Se não existir, é criada normalmente.
 */
async function CompraInicial(): Promise<void> {
  const codForn = await codigoFornecedor('12345678000190');
  const chave = { numero: '000000101', modelo: MODELO, serie: SERIE, codForn };

  const [compra] = await sql`
    SELECT "frete", "seguro", "despesas" FROM "Compras"
    WHERE "numero" = ${chave.numero} AND "modelo" = ${chave.modelo}
      AND "serie" = ${chave.serie} AND "codForn" = ${chave.codForn}
  `;

  if (!compra) {
    await LancarCompra({
      numero: chave.numero,
      fornecedor: '12345678000190',
      condicao: 'À VISTA',
      emissao: -80,
      diasAteChegada: 2,
      frete: '60.00',
      seguro: '20.00',
      despesas: '20.00',
      itens: [
        {
          produto: 'MOUSE LOGITECH MX MASTER 3S SEM FIO',
          quantidade: 5,
          valorUnitario: '380.00',
          desconto: '0.00',
          unidade: 'UN',
        },
        {
          produto: 'SSD KINGSTON A400 480GB SATA III',
          quantidade: 10,
          valorUnitario: '210.00',
          desconto: '100.00',
          unidade: 'UN',
        },
      ],
      fretePorConta: 'Emitente',
    });

    return;
  }

  const [semContas] = await sql`
    SELECT 1 AS ausente WHERE NOT EXISTS (
      SELECT 1 FROM "ContasAPagar"
      WHERE "numero" = ${chave.numero} AND "modelo" = ${chave.modelo}
        AND "serie" = ${chave.serie} AND "codFornecedor" = ${chave.codForn}
    )
  `;

  if (!semContas) {
    return;
  }

  const itens = await sql`
    SELECT "quantidade", "valorUnitario", "desconto" FROM "CompraProduto"
    WHERE "numero" = ${chave.numero} AND "modelo" = ${chave.modelo}
      AND "serie" = ${chave.serie} AND "codForn" = ${chave.codForn}
  `;
  const { vlrTotal } = CalcularCompra({
    frete: compra.frete,
    seguro: compra.seguro,
    despesas: compra.despesas,
    itens: itens.map((item) => ({
      quantidade: item.quantidade,
      valorUnitario: item.valorUnitario,
      desconto: item.desconto,
    })),
  } as Parameters<typeof CalcularCompra>[0]);

  await sql.begin(async (transaction) => {
    // As versões antigas gravavam uma parcela única de 4.000,00 (desconto lido como total do
    // item); a soma das parcelas tem de fechar no total calculado, como no lançamento.
    await transaction`
      UPDATE "CompraParcelas" SET "valor" = ${vlrTotal}
      WHERE "numero" = ${chave.numero} AND "modelo" = ${chave.modelo}
        AND "serie" = ${chave.serie} AND "codForn" = ${chave.codForn}
        AND (SELECT COUNT(*) FROM "CompraParcelas"
             WHERE "numero" = ${chave.numero} AND "modelo" = ${chave.modelo}
               AND "serie" = ${chave.serie} AND "codForn" = ${chave.codForn}) = 1
    `;

    await contasPagamentoService.CreatePagamentosPorCompra(
      chave,
      vlrTotal,
      CODIGO_USUARIO,
      transaction
    );
  });
}

export async function SeedCompras(): Promise<void> {
  await CompraInicial();

  for (const compra of COMPRAS) {
    await LancarCompra(compra);
  }
}

// ---------- Vendas ----------

interface VendaCenario {
  numero: string;
  cliente: string;
  condicao: string;
  emissao: number;
  // Dias entre a emissão e a saída; `null` = venda sem data de saída.
  diasAteSaida: number | null;
  transportadora?: string;
  frete: string;
  seguro: string;
  despesas: string;
  itens: { produto: string; quantidade: number; desconto: string }[];
  fretePorConta: FretePorConta;
  infoCompl?: string;
  baixas?: BaixaCenario[];
  cancelar?: string;
}

const VENDAS: VendaCenario[] = [
  // Venda simples à vista, em aberto e já vencida.
  {
    numero: '000000501',
    cliente: 'ANA PAULA LIMA',
    condicao: 'À VISTA',
    emissao: -75,
    diasAteSaida: 0,
    frete: '0.00',
    seguro: '0.00',
    despesas: '0.00',
    itens: [{ produto: 'MOUSE LOGITECH MX MASTER 3S SEM FIO', quantidade: 1, desconto: '0.00' }],
    fretePorConta: 'Sem frete',
  },
  // Pessoa jurídica, três produtos com desconto, transportadora e três parcelas; a 1ª foi
  // recebida antes do vencimento.
  {
    numero: '000000502',
    cliente: 'TECNOLOGIA E SOLUÇÕES BRASIL LTDA',
    condicao: '30/60/90 DIAS',
    emissao: -40,
    diasAteSaida: 1,
    transportadora: '66777888000144',
    frete: '90.00',
    seguro: '10.00',
    despesas: '0.00',
    itens: [
      {
        produto: 'NOTEBOOK DELL INSPIRON 15 CORE I5 16GB 512GB SSD',
        quantidade: 2,
        desconto: '100.00',
      },
      { produto: 'ROTEADOR WI-FI 6 AX1800 DUAL BAND', quantidade: 3, desconto: '0.00' },
      { produto: 'MOUSE LOGITECH MX MASTER 3S SEM FIO', quantidade: 2, desconto: '20.00' },
    ],
    fretePorConta: 'Emitente',
    infoCompl: 'GARANTIA DE 12 MESES NOS EQUIPAMENTOS.',
    baixas: [{ parcela: 1, dia: -12 }],
  },
  // À vista recebida antes do vencimento: a condição concede 5% de desconto.
  {
    numero: '000000503',
    cliente: 'CARLOS EDUARDO SANTOS',
    condicao: 'À VISTA',
    emissao: -6,
    diasAteSaida: 0,
    frete: '0.00',
    seguro: '0.00',
    despesas: '0.00',
    itens: [{ produto: 'SSD KINGSTON A400 480GB SATA III', quantidade: 1, desconto: '0.00' }],
    fretePorConta: 'Sem frete',
    baixas: [{ parcela: 1, dia: -6 }],
  },
  // Entrada (PIX) recebida e saldo a receber; sem data de saída.
  {
    numero: '000000504',
    cliente: 'PADARIA PÃO QUENTE ME',
    condicao: 'ENTRADA + 30 DIAS',
    emissao: -25,
    diasAteSaida: null,
    frete: '0.00',
    seguro: '0.00',
    despesas: '0.00',
    itens: [
      { produto: 'CABO DE REDE CAT6 (METRO)', quantidade: 50, desconto: '0.00' },
      { produto: 'ROTEADOR WI-FI 6 AX1800 DUAL BAND', quantidade: 1, desconto: '0.00' },
      { produto: 'SUPORTE ARTICULADO PARA MONITOR 17-32', quantidade: 2, desconto: '10.00' },
    ],
    fretePorConta: 'Sem frete',
    baixas: [{ parcela: 1, dia: -24 }],
  },
  // Venda cancelada: estoque devolvido, nota e contas canceladas.
  {
    numero: '000000505',
    cliente: 'FERNANDA ROCHA MELLO',
    condicao: '30 DIAS',
    emissao: -15,
    diasAteSaida: 0,
    frete: '0.00',
    seguro: '0.00',
    despesas: '0.00',
    itens: [{ produto: 'MOUSE LOGITECH MX MASTER 3S SEM FIO', quantidade: 2, desconto: '0.00' }],
    fretePorConta: 'Sem frete',
    cancelar: 'CLIENTE DESISTIU DA COMPRA ANTES DA ENTREGA.',
  },
  // Inadimplência: juros de 2%, a 1ª parcela recebida com atraso (multa) e as outras vencidas.
  {
    numero: '000000506',
    cliente: 'GABRIEL TORRES NUNES',
    condicao: '15/30/45 DIAS COM JUROS',
    emissao: -60,
    diasAteSaida: 2,
    frete: '25.00',
    seguro: '0.00',
    despesas: '5.00',
    itens: [{ produto: 'TECLADO MECANICO GAMER RGB', quantidade: 2, desconto: '0.00' }],
    fretePorConta: 'Destinatário',
    baixas: [{ parcela: 1, dia: -40 }],
  },
];

async function LancarVenda(cenario: VendaCenario): Promise<void> {
  const codCliente = await codigoCliente(cenario.cliente);
  const chave = { numero: cenario.numero, modelo: MODELO, serie: SERIE, codCliente };

  const [existente] = await sql`
    SELECT 1 AS existe FROM "Vendas"
    WHERE "numero" = ${chave.numero} AND "modelo" = ${chave.modelo} AND "serie" = ${chave.serie}
      AND "codCliente" = ${chave.codCliente}
  `;

  if (!existente) {
    const itens = await Promise.all(
      cenario.itens.map(async ({ produto, ...item }) => ({
        codProduto: await codigoProduto(produto),
        ...item,
      }))
    );
    for (const item of itens) {
      await GarantirSaldo(item.codProduto, item.quantidade);
    }

    const dtEmissao = DiaRelativo(cenario.emissao);
    const codCondDePag = await codigoCondicao(cenario.condicao);
    const { parcelas } = await vendasService.GerarParcelas({
      codCondDePag,
      dtEmissao,
      frete: cenario.frete,
      seguro: cenario.seguro,
      despesas: cenario.despesas,
      itens,
    } as Parameters<typeof vendasService.GerarParcelas>[0]);

    await vendasService.CreateVenda(
      createVendaSchema.parse({
        ...chave,
        codTransp: cenario.transportadora
          ? await codigoTransportadora(cenario.transportadora)
          : null,
        codCondDePag,
        dtEmissao,
        dtSaida:
          cenario.diasAteSaida === null
            ? null
            : DiaRelativo(cenario.emissao + cenario.diasAteSaida),
        frete: cenario.frete,
        seguro: cenario.seguro,
        despesas: cenario.despesas,
        itens,
        parcelas,
        fretePorConta: cenario.fretePorConta,
        infoCompl: cenario.infoCompl ?? null,
      }),
      CODIGO_USUARIO
    );
  }

  for (const baixa of cenario.baixas ?? []) {
    const [conta] = await sql`
      SELECT "isActive", "dtBaixa" FROM "ContasAReceber"
      WHERE "numero" = ${chave.numero} AND "modelo" = ${chave.modelo} AND "serie" = ${chave.serie}
        AND "codCliente" = ${codCliente} AND "parcela" = ${baixa.parcela}
    `;

    if (conta?.isActive && !conta.dtBaixa) {
      await contasReceberService.BaixarConta(
        { ...chave, parcela: baixa.parcela },
        DiaRelativo(baixa.dia),
        CODIGO_USUARIO
      );
    }
  }

  if (cenario.cancelar) {
    const [venda] = await sql`
      SELECT "justificativaCancelamento" FROM "Vendas"
      WHERE "numero" = ${chave.numero} AND "modelo" = ${chave.modelo} AND "serie" = ${chave.serie}
        AND "codCliente" = ${chave.codCliente}
    `;

    if (venda.justificativaCancelamento === null) {
      await vendasService.CancelarVenda(chave, cenario.cancelar, CODIGO_USUARIO);
    }
  }
}

export async function SeedVendas(): Promise<void> {
  for (const venda of VENDAS) {
    await LancarVenda(venda);
  }
}

// ---------- Ordens de serviço ----------

interface FichaEquipamento {
  equipamento: string;
  grupoUser: string | null;
  soEq: string;
  socketEq: string;
  memoriaRam: string;
  tipoOffice: string;
  placaMae: string;
  bios: string;
  capacidadeRam: string;
  possuiSSD: boolean;
  possuiHD: boolean;
  capacidadeArmz: string;
  usoArmz: string;
}

interface FaturamentoCenario {
  tipo: 'pecas' | 'servicos';
  numero: string;
  condicao: string;
  emissao: number;
  transportadora?: string;
  fretePorConta?: FretePorConta;
  infoCompl?: string;
  // Parcelas já recebidas (dia relativo); as demais ficam a receber.
  recebimentos?: BaixaCenario[];
}

interface OrdemServicoCenario {
  cliente: string;
  atendente: string;
  defeito: string;
  tipoOdS: string;
  acessorio?: string;
  obsBalcao?: string;
  solicitante?: string;
  aparelho: {
    aparelho?: string;
    serie?: string;
    modelo?: string;
    voltagem: string;
    garantia?: string;
  };
  diagnostico?: {
    historicoManutencao?: string;
    equipamento?: FichaEquipamento;
    // Primeiros procedimentos da checklist: `confirmados` checados e `pendentes` com falha
    // (exigem observação); o restante da checklist fica sem preencher.
    confirmados: number;
    pendentes: number;
    orcamento?: { peca: string; vlrPv: string; aprovado: boolean }[];
    reprovar?: string[]; // peças do orçamento reprovadas depois (decisão por item)
  };
  execucao?: {
    servicos: { servico: string; quantidade: number; tecnico: string }[];
    substituicoes?: { peca: string; quantidade: number; valorUnitario: number }[];
    obsTecnica?: string;
  };
  faturamentos?: FaturamentoCenario[];
  entregarPara?: string;
  cancelar?: string;
}

const FICHA_ESCRITORIO: FichaEquipamento = {
  equipamento: 'DESKTOP POSITIVO MASTER D570',
  grupoUser: 'ESCRITÓRIO',
  soEq: 'WIN10',
  socketEq: 'LGA1151',
  memoriaRam: '8GB',
  tipoOffice: 'M365',
  placaMae: 'POSITIVO H310',
  bios: 'AMI BIOS 1.02',
  capacidadeRam: '8GB',
  possuiSSD: true,
  possuiHD: true,
  capacidadeArmz: '1TB',
  usoArmz: '80%',
};

// Ficha mínima: só obrigatórios, sem grupo de usuários e sem HD.
const FICHA_NOTEBOOK: FichaEquipamento = {
  equipamento: 'NOTEBOOK LENOVO IDEAPAD 3',
  grupoUser: null,
  soEq: 'WIN11',
  socketEq: 'BGA',
  memoriaRam: '8GB',
  tipoOffice: 'NENHUM',
  placaMae: 'LENOVO LNVNB161216',
  bios: 'LENOVO H5CN',
  capacidadeRam: '16GB',
  possuiSSD: true,
  possuiHD: false,
  capacidadeArmz: '512GB',
  usoArmz: '35%',
};

const ORDENS_SERVICO: OrdemServicoCenario[] = [
  // 1 — Recém-aberta, tudo preenchido (checklist padrão, sem diagnóstico nem ficha).
  {
    cliente: 'ANA PAULA LIMA',
    atendente: 'JULIANA PEREIRA DIAS',
    defeito: 'NÃO LIGA',
    tipoOdS: 'MANUTENÇÃO',
    acessorio: 'CARREGADOR',
    obsBalcao: 'CLIENTE RELATA QUE PAROU DE FUNCIONAR APÓS QUEDA DE ENERGIA',
    solicitante: 'ANA PAULA LIMA',
    aparelho: {
      aparelho: 'NOTEBOOK',
      serie: 'SN12345ABC',
      modelo: 'INSPIRON 15 3520',
      voltagem: 'BIVOLT',
      garantia: '12 MESES',
    },
  },
  // 2 — Executada, aguardando faturamento (peça aprovada + serviço), com ficha completa.
  {
    cliente: 'CARLOS EDUARDO SANTOS',
    atendente: 'JULIANA PEREIRA DIAS',
    defeito: 'LENTIDÃO EXCESSIVA',
    tipoOdS: 'MANUTENÇÃO',
    obsBalcao: 'CLIENTE RELATA LENTIDÃO AO ABRIR PROGRAMAS',
    aparelho: {
      aparelho: 'DESKTOP',
      serie: 'SN99887766',
      modelo: 'MASTER D570',
      voltagem: '220V',
      garantia: '90 DIAS',
    },
    diagnostico: {
      historicoManutencao:
        'MEMÓRIA RAM INSUFICIENTE PARA O USO RELATADO — RECOMENDADA TROCA/AMPLIAÇÃO.',
      equipamento: FICHA_ESCRITORIO,
      confirmados: 2,
      pendentes: 1,
      orcamento: [{ peca: 'MEMÓRIA RAM 8GB DDR4', vlrPv: '180.00', aprovado: true }],
    },
    execucao: {
      servicos: [
        {
          servico: 'LIMPEZA INTERNA E TROCA DE PASTA TÉRMICA',
          quantidade: 1,
          tecnico: 'MARIANA COSTA FERREIRA',
        },
      ],
      substituicoes: [{ peca: 'MEMÓRIA RAM 8GB DDR4', quantidade: 1, valorUnitario: 180 }],
      obsTecnica: 'MEMÓRIA SUBSTITUÍDA E SISTEMA OTIMIZADO; DESEMPENHO NORMALIZADO NOS TESTES.',
    },
  },
  // 3 — Garantia com diagnóstico e peça orçada aguardando a aprovação do cliente.
  {
    cliente: 'CARLOS EDUARDO SANTOS',
    atendente: 'PEDRO HENRIQUE LOPES',
    defeito: 'TELA COM LINHAS NA IMAGEM',
    tipoOdS: 'GARANTIA',
    acessorio: 'CARREGADOR E MOCHILA',
    obsBalcao: 'EQUIPAMENTO DENTRO DO PRAZO DE GARANTIA',
    solicitante: 'CARLOS EDUARDO SANTOS',
    aparelho: {
      aparelho: 'NOTEBOOK',
      serie: 'LNV2024X9',
      modelo: 'IDEAPAD 3 15IAU7',
      voltagem: 'BIVOLT',
      garantia: '12 MESES',
    },
    diagnostico: {
      historicoManutencao: 'FLAT DA TELA COM MAU CONTATO; PAINEL COM DANO FÍSICO.',
      equipamento: FICHA_NOTEBOOK,
      confirmados: 3,
      pendentes: 1,
      orcamento: [{ peca: 'TELA NOTEBOOK 15.6"', vlrPv: '460.00', aprovado: false }],
    },
  },
  // 4 — Aberta só com os obrigatórios (aparelho só com voltagem; sem acessório, observação
  // nem solicitante).
  {
    cliente: 'TECNOLOGIA E SOLUÇÕES BRASIL LTDA',
    atendente: 'JULIANA PEREIRA DIAS',
    defeito: 'REDE INSTÁVEL NA FILIAL',
    tipoOdS: 'INSTALAÇÃO',
    aparelho: { voltagem: 'BIVOLT' },
  },
  // 5 — Diagnóstico sem ficha, sem orçamento e sem histórico, com checklist parcial.
  {
    cliente: 'FERNANDA ROCHA MELLO',
    atendente: 'PEDRO HENRIQUE LOPES',
    defeito: 'NOTEBOOK SUPERAQUECENDO',
    tipoOdS: 'MANUTENÇÃO',
    acessorio: 'CARREGADOR',
    aparelho: { aparelho: 'NOTEBOOK', modelo: 'ASPIRE 5', voltagem: '127V' },
    diagnostico: { confirmados: 1, pendentes: 1 },
  },
  // 6 — Só serviços (sem peças): faturada pela NFS-e em 2 parcelas a receber; a entrega
  // fica bloqueada até a quitação. Execução sem observações técnicas.
  {
    cliente: 'GABRIEL TORRES NUNES',
    atendente: 'JULIANA PEREIRA DIAS',
    defeito: 'FORMATAÇÃO E BACKUP DOS DADOS',
    tipoOdS: 'MANUTENÇÃO',
    aparelho: {
      aparelho: 'NOTEBOOK',
      serie: 'ACR556677',
      modelo: 'ASPIRE 3',
      voltagem: 'BIVOLT',
      garantia: '3 MESES',
    },
    diagnostico: {
      confirmados: 2,
      pendentes: 0,
      historicoManutencao: 'DISCO COM SETORES RUINS; BACKUP PRIORITÁRIO.',
    },
    execucao: {
      servicos: [
        { servico: 'BACKUP E MIGRAÇÃO DE DADOS', quantidade: 1, tecnico: 'CARLA MENDES SOUZA' },
        {
          servico: 'FORMATAÇÃO E INSTALAÇÃO DE SISTEMA OPERACIONAL',
          quantidade: 1,
          tecnico: 'ROBERTO ALVES SILVA',
        },
      ],
    },
    faturamentos: [
      { tipo: 'servicos', numero: '000000701', condicao: '2X SEM JUROS', emissao: -10 },
    ],
  },
  // 7 — Fluxo completo até a entrega: peças e serviços faturados em duas vendas, todas as
  // parcelas recebidas e a OS entregue.
  {
    cliente: 'GABRIEL TORRES NUNES',
    atendente: 'PEDRO HENRIQUE LOPES',
    defeito: 'TECLADO FALHANDO E BATERIA NÃO CARREGA',
    tipoOdS: 'MANUTENÇÃO',
    acessorio: 'CARREGADOR',
    solicitante: 'GABRIEL TORRES NUNES',
    aparelho: {
      aparelho: 'NOTEBOOK',
      serie: 'DLL778899',
      modelo: 'LATITUDE 3420',
      voltagem: 'BIVOLT',
      garantia: '6 MESES',
    },
    diagnostico: {
      historicoManutencao: 'TECLADO COM TECLAS OXIDADAS; BATERIA COM CICLOS ESGOTADOS.',
      equipamento: FICHA_NOTEBOOK,
      confirmados: 3,
      pendentes: 0,
      orcamento: [
        { peca: 'TECLADO ABNT2', vlrPv: '170.00', aprovado: true },
        { peca: 'BATERIA DE NOTEBOOK', vlrPv: '290.00', aprovado: true },
      ],
    },
    execucao: {
      servicos: [
        {
          servico: 'LIMPEZA INTERNA E TROCA DE PASTA TÉRMICA',
          quantidade: 1,
          tecnico: 'ROBERTO ALVES SILVA',
        },
      ],
      substituicoes: [
        { peca: 'TECLADO ABNT2', quantidade: 1, valorUnitario: 170 },
        { peca: 'BATERIA DE NOTEBOOK', quantidade: 1, valorUnitario: 290 },
      ],
      obsTecnica: 'TECLADO E BATERIA SUBSTITUÍDOS; AUTONOMIA DE 4H NOS TESTES.',
    },
    faturamentos: [
      {
        tipo: 'pecas',
        numero: '000000601',
        condicao: '30 DIAS',
        emissao: -20,
        transportadora: '55555555000155',
        fretePorConta: 'Emitente',
        infoCompl: 'PEÇAS COM GARANTIA DE 90 DIAS.',
        recebimentos: [{ parcela: 1, dia: -5 }],
      },
      {
        tipo: 'servicos',
        numero: '000000702',
        condicao: 'À VISTA',
        emissao: -20,
        recebimentos: [{ parcela: 1, dia: -20 }],
      },
    ],
    entregarPara: 'GABRIEL TORRES NUNES',
  },
  // 8 — Faturada e depois cancelada: vendas, notas e contas canceladas; estoque devolvido.
  {
    cliente: 'ANA PAULA LIMA',
    atendente: 'JULIANA PEREIRA DIAS',
    defeito: 'TELA TRINCADA APÓS QUEDA',
    tipoOdS: 'MANUTENÇÃO',
    aparelho: { aparelho: 'NOTEBOOK', serie: 'SAM334455', modelo: 'NP350', voltagem: 'BIVOLT' },
    diagnostico: {
      confirmados: 2,
      pendentes: 1,
      orcamento: [{ peca: 'TELA NOTEBOOK 15.6"', vlrPv: '450.00', aprovado: true }],
    },
    execucao: {
      servicos: [
        { servico: 'TROCA DE TELA DE NOTEBOOK', quantidade: 1, tecnico: 'MARIANA COSTA FERREIRA' },
      ],
      substituicoes: [{ peca: 'TELA NOTEBOOK 15.6"', quantidade: 1, valorUnitario: 450 }],
      obsTecnica: 'TELA SUBSTITUÍDA.',
    },
    faturamentos: [
      {
        tipo: 'pecas',
        numero: '000000602',
        condicao: 'À VISTA',
        emissao: -9,
        fretePorConta: 'Sem frete',
      },
      { tipo: 'servicos', numero: '000000703', condicao: 'À VISTA', emissao: -9 },
    ],
    cancelar: 'CLIENTE CONTESTOU O VALOR APÓS O FATURAMENTO.',
  },
  // 9 — Orçamento com uma peça aprovada e outra reprovada; execução com peça e serviço, mas
  // só as peças foram faturadas (faturamento parcial: a OS segue "Executada").
  {
    cliente: 'PADARIA PÃO QUENTE ME',
    atendente: 'PEDRO HENRIQUE LOPES',
    defeito: 'COMPUTADOR DO CAIXA NÃO INICIA',
    tipoOdS: 'URGENTE',
    acessorio: 'CABO DE FORÇA',
    obsBalcao: 'CLIENTE PRECISA DO EQUIPAMENTO ATÉ O FIM DA SEMANA',
    solicitante: 'PROPRIETÁRIO',
    aparelho: {
      aparelho: 'DESKTOP',
      serie: 'POS112233',
      modelo: 'MASTER D570',
      voltagem: '220V',
      garantia: '30 DIAS',
    },
    diagnostico: {
      historicoManutencao: 'FONTE E MEMÓRIA COM FALHA; SUPERAQUECIMENTO PERIÓDICO.',
      equipamento: FICHA_ESCRITORIO,
      confirmados: 2,
      pendentes: 2,
      orcamento: [
        { peca: 'MEMÓRIA RAM 8GB DDR4', vlrPv: '230.00', aprovado: true },
        { peca: 'PASTA TÉRMICA', vlrPv: '38.00', aprovado: false },
      ],
      reprovar: ['PASTA TÉRMICA'],
    },
    execucao: {
      servicos: [
        {
          servico: 'LIMPEZA INTERNA E TROCA DE PASTA TÉRMICA',
          quantidade: 1,
          tecnico: 'CARLA MENDES SOUZA',
        },
      ],
      substituicoes: [{ peca: 'MEMÓRIA RAM 8GB DDR4', quantidade: 1, valorUnitario: 230 }],
      obsTecnica: 'MEMÓRIA TROCADA; CLIENTE RECUSOU A PASTA TÉRMICA.',
    },
    faturamentos: [
      {
        tipo: 'pecas',
        numero: '000000603',
        condicao: 'À VISTA',
        emissao: -4,
        fretePorConta: 'Sem frete',
      },
    ],
  },
  // 10 — Aberta com solicitante diferente do cliente — sem nenhum andamento (excluível).
  {
    cliente: 'CARLOS EDUARDO SANTOS',
    atendente: 'JULIANA PEREIRA DIAS',
    defeito: 'SEM IMAGEM NO MONITOR',
    tipoOdS: 'ORÇAMENTO',
    acessorio: 'CABO HDMI E FONTE',
    obsBalcao: 'TRAZIDO PELO IRMÃO DO CLIENTE',
    solicitante: 'JOSÉ SANTOS',
    aparelho: {
      aparelho: 'MONITOR',
      serie: 'MON445566',
      modelo: 'LED 24 POLEGADAS',
      voltagem: 'BIVOLT',
    },
  },
  // 11 — Aberta e cancelada antes de qualquer andamento.
  {
    cliente: 'GABRIEL TORRES NUNES',
    atendente: 'PEDRO HENRIQUE LOPES',
    defeito: 'NÃO RECONHECE O HD',
    tipoOdS: 'MANUTENÇÃO',
    aparelho: { aparelho: 'DESKTOP', modelo: 'GAMER 2020', voltagem: '220V' },
    cancelar: 'CLIENTE DESISTIU DO REPARO.',
  },
];

interface EstadoOrdem {
  numOdS: number;
  codCliente: number;
  situacao: string | null;
  dtAtendimento: Date | null;
  dtExecucao: Date | null;
}

async function BuscarOrdem(codCliente: number, defeito: string): Promise<EstadoOrdem | null> {
  const [ordem] = await sql<EstadoOrdem[]>`
    SELECT "numOdS", "codCliente", "situacao", "dtAtendimento", "dtExecucao"
    FROM "OrdemDeServicos" WHERE "codCliente" = ${codCliente} AND "defeito" = ${defeito}
    ORDER BY "numOdS" LIMIT 1
  `;

  return ordem ?? null;
}

async function ProcessarOrdem(cenario: OrdemServicoCenario): Promise<void> {
  const codCliente = await codigoCliente(cenario.cliente);
  let ordem = await BuscarOrdem(codCliente, cenario.defeito);

  if (!ordem) {
    await ordensService.AbrirOS(
      {
        codCliente,
        atendente: cenario.atendente,
        defeito: cenario.defeito,
        tipoOdS: cenario.tipoOdS,
        acessorio: cenario.acessorio ?? null,
        obsBalcao: cenario.obsBalcao ?? null,
        solicitante: cenario.solicitante ?? null,
        aparelho: {
          aparelho: cenario.aparelho.aparelho ?? null,
          serie: cenario.aparelho.serie ?? null,
          modelo: cenario.aparelho.modelo ?? null,
          voltagem: cenario.aparelho.voltagem,
          garantia: cenario.aparelho.garantia ?? null,
        },
      },
      CODIGO_USUARIO
    );
    ordem = (await BuscarOrdem(codCliente, cenario.defeito)) as EstadoOrdem;
  }

  const { numOdS } = ordem;

  // Diagnóstico — só enquanto ainda não houve (dtAtendimento nula).
  if (cenario.diagnostico && !ordem.dtAtendimento) {
    const diagnostico = cenario.diagnostico;
    const checklist = await sql`
      SELECT "codProcedimento" FROM "ProcedimentosOdS"
      WHERE "numOdS" = ${numOdS} AND "isActive" = true ORDER BY "ordem"
    `;
    const preenchidos = diagnostico.confirmados + diagnostico.pendentes;
    const orcamento = await Promise.all(
      (diagnostico.orcamento ?? []).map(async ({ peca, vlrPv, aprovado }) => ({
        codPeca: await Buscar('Pecas', 'codPeca', 'peca', peca),
        vlrPv,
        aprovado,
      }))
    );

    await ordensService.RegistrarDiagnostico(
      numOdS,
      {
        historicoManutencao: diagnostico.historicoManutencao ?? null,
        equipamento: diagnostico.equipamento ?? null,
        procedimentos: checklist.slice(0, preenchidos).map((item, indice) => {
          const confirmado = indice < diagnostico.confirmados;

          return {
            codProcedimento: item.codProcedimento,
            posicao: indice % 2 === 0 ? 'INTERNO' : 'EXTERNO',
            checagem: confirmado,
            dthFim: new Date(),
            obsProcedimento: confirmado
              ? null
              : 'RESPOSTA INTERMITENTE — ENCAMINHADO PARA ANÁLISE DETALHADA.',
          };
        }),
        orcamentoPecas: orcamento,
      },
      CODIGO_USUARIO
    );

    for (const peca of diagnostico.reprovar ?? []) {
      await ordensService.ReprovarOrcamentoPeca(
        numOdS,
        await Buscar('Pecas', 'codPeca', 'peca', peca),
        CODIGO_USUARIO
      );
    }
  }

  // Execução (substituições e serviços) — só enquanto não foi salva (dtExecucao nula).
  if (cenario.execucao && !ordem.dtExecucao) {
    const { servicos, substituicoes = [], obsTecnica } = cenario.execucao;

    if (substituicoes.length > 0) {
      await ordensService.RegistrarSubstituicaoPecas(
        numOdS,
        {
          pecas: await Promise.all(
            substituicoes.map(async ({ peca, quantidade, valorUnitario }) => ({
              codPeca: await Buscar('Pecas', 'codPeca', 'peca', peca),
              qtdPeca: quantidade,
              vlrUnitarioPeca: valorUnitario,
            }))
          ),
        },
        CODIGO_USUARIO
      );
    }

    await ordensService.RegistrarExecucao(
      numOdS,
      {
        servicos: await Promise.all(
          servicos.map(async ({ servico, quantidade, tecnico }) => ({
            codServico: await Buscar('Servicos', 'codServico', 'servico', servico),
            qtdServico: quantidade,
            codFuncionario: await Buscar('Funcionarios', 'codFuncionario', 'funcionario', tecnico),
          }))
        ),
        obsTecnica: obsTecnica ?? null,
      },
      CODIGO_USUARIO
    );
  }

  // Faturamento por grupo (peças = NF-e, serviços = NFS-e) e recebimentos das parcelas.
  for (const faturamento of cenario.faturamentos ?? []) {
    const [venda] = await sql`
      SELECT 1 AS existe FROM "Vendas"
      WHERE "numOdS" = ${numOdS} AND "numero" = ${faturamento.numero}
        AND "modelo" = ${MODELO} AND "serie" = ${SERIE}
    `;

    if (!venda) {
      if (faturamento.tipo === 'pecas') {
        for (const { peca, quantidade } of cenario.execucao?.substituicoes ?? []) {
          const [pecaOS] = await sql`
            SELECT "codProduto" FROM "Pecas" WHERE "peca" = ${peca}
          `;

          await GarantirSaldo(pecaOS.codProduto, quantidade);
        }
      }

      const codCondDePag = await codigoCondicao(faturamento.condicao);
      const dtEmissao = DiaRelativo(faturamento.emissao);
      const { parcelas } = await faturamentoService.GerarParcelas(numOdS, {
        tipo: faturamento.tipo,
        codCondDePag,
        dtEmissao,
      });

      await faturamentoService.Faturar(
        numOdS,
        faturarOSSchema.parse({
          tipo: faturamento.tipo,
          numero: faturamento.numero,
          modelo: MODELO,
          serie: SERIE,
          codCondDePag,
          dtEmissao,
          codTransp: faturamento.transportadora
            ? await codigoTransportadora(faturamento.transportadora)
            : null,
          dtSaida: faturamento.tipo === 'pecas' ? dtEmissao : null,
          fretePorConta: faturamento.fretePorConta ?? null,
          infoCompl: faturamento.infoCompl ?? null,
          parcelas,
        }),
        CODIGO_USUARIO
      );
    }

    for (const recebimento of faturamento.recebimentos ?? []) {
      const [conta] = await sql`
        SELECT "codCliente", "isActive", "dtBaixa" FROM "ContasAReceber"
        WHERE "numOdS" = ${numOdS} AND "numero" = ${faturamento.numero}
          AND "modelo" = ${MODELO} AND "serie" = ${SERIE} AND "parcela" = ${recebimento.parcela}
      `;

      if (conta?.isActive && !conta.dtBaixa) {
        await contasReceberService.BaixarConta(
          {
            numero: faturamento.numero,
            modelo: MODELO,
            serie: SERIE,
            codCliente: conta.codCliente,
            parcela: recebimento.parcela,
          },
          DiaRelativo(recebimento.dia),
          CODIGO_USUARIO
        );
      }
    }
  }

  const [atual] = await sql`SELECT "situacao" FROM "OrdemDeServicos" WHERE "numOdS" = ${numOdS}`;

  if (cenario.entregarPara && atual.situacao === 'Faturada') {
    await faturamentoService.Entregar(numOdS, cenario.entregarPara, CODIGO_USUARIO);
  }

  if (cenario.cancelar && atual.situacao !== 'Cancelada') {
    await faturamentoService.CancelarOS(numOdS, cenario.cancelar, CODIGO_USUARIO);
  }
}

export async function SeedOrdensServico(): Promise<void> {
  for (const ordem of ORDENS_SERVICO) {
    await ProcessarOrdem(ordem);
  }
}
