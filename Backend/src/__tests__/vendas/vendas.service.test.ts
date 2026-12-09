import { describe, it, expect, vi, beforeEach } from 'vitest';
import { VendasService } from '../../modules/vendas/vendas.service';

vi.mock('../../shared/transaction/withTransaction', () => ({
  WithTransaction: (callback: (transaction: unknown) => unknown) => callback('tx'),
}));

const ID = { numero: '000000001', modelo: '55', serie: '01', codCliente: 1 };
const VENDA = { ...ID, frete: '10.00', seguro: '0.00', despesas: '5.00' };
const ITENS = [{ codProduto: 1, quantidade: 2, valorUnitario: '50.00', desconto: '1.00' }];

const PRODUTO = {
  codProd: 1,
  produto: 'MOUSE',
  undProduto: 'UN',
  estoque: 5,
  precoVenda: '50.00',
  custoMedioProd: '20.000000',
  custoProd: '20.000000',
};

// 2 × (50,00 − 1,00) + 10,00 + 5,00 = 113,00
const PEDIDO = {
  numero: '000000001',
  modelo: '55',
  serie: '01',
  codCliente: 1,
  codTransp: null,
  codCondDePag: 1,
  dtEmissao: '2026-01-10',
  dtSaida: '2026-01-10',
  frete: '10.00',
  seguro: '0.00',
  despesas: '5.00',
  itens: [{ codProduto: 1, quantidade: 2, desconto: '1.00' }],
  parcelas: [{ numParcela: 1, codFormaDePag: 1, valor: '113.00', dtVencimento: '2026-02-10' }],
  fretePorConta: 'Sem frete' as const,
  infoCompl: null,
};

describe('VendasService', () => {
  const repo = {
    List: vi.fn(),
    FindById: vi.fn(),
    ListItens: vi.fn(),
    ListParcelas: vi.fn(),
    ExisteDocumento: vi.fn(),
    Create: vi.fn(),
    CreateItem: vi.fn(),
    CreateServico: vi.fn(),
    ListServicos: vi.fn(),
    CreateParcela: vi.fn(),
    Cancelar: vi.fn(),
  };
  const clientes = { FindById: vi.fn() };
  const transportadoras = { FindById: vi.fn() };
  const condicoes = { FindById: vi.fn() };
  const produtos = {
    FindById: vi.fn(),
    FindByIdForUpdate: vi.fn(),
    AtualizarEstoqueCusto: vi.fn(),
  };
  const parcelasCondicao = { List: vi.fn() };
  const formas = { FindById: vi.fn() };
  const contasReceber = { CreateRecebimentosPorVenda: vi.fn(), CancelarContasDaVenda: vi.fn() };
  const notas = {
    Create: vi.fn(),
    CreateItem: vi.fn(),
    FindByVenda: vi.fn(),
    Cancelar: vi.fn(),
    List: vi.fn(),
  };
  const notasServico = {
    Create: vi.fn(),
    CreateItem: vi.fn(),
    FindByVenda: vi.fn(),
    Cancelar: vi.fn(),
    List: vi.fn(),
  };
  const ordensServico = { FindById: vi.fn(), AtualizarSituacao: vi.fn() };
  let service: VendasService;

  beforeEach(() => {
    vi.resetAllMocks();
    clientes.FindById.mockResolvedValue({ codCliente: 1 });
    condicoes.FindById.mockResolvedValue({ codCondDePag: 1, juroCondPag: '0.00' });
    formas.FindById.mockResolvedValue({ codFormaDePag: 1 });
    produtos.FindByIdForUpdate.mockResolvedValue(PRODUTO);
    repo.ExisteDocumento.mockResolvedValue(false);
    repo.FindById.mockResolvedValue(VENDA);
    repo.ListItens.mockResolvedValue(ITENS);
    repo.ListParcelas.mockResolvedValue([{ numParcela: 1 }]);
    repo.ListServicos.mockResolvedValue([]);
    notas.FindByVenda.mockResolvedValue(null);
    notasServico.FindByVenda.mockResolvedValue(null);
    service = new VendasService(
      repo as never,
      clientes as never,
      transportadoras as never,
      condicoes as never,
      produtos as never,
      parcelasCondicao as never,
      formas as never,
      contasReceber as never,
      notas as never,
      notasServico as never,
      ordensServico as never
    );
  });

  it('ListVendas calcula o vlrTotal a partir dos itens', async () => {
    repo.List.mockResolvedValue([VENDA]);

    const [venda] = await service.ListVendas();

    expect(venda.vlrTotal).toBe('113.00');
  });

  it('FindVenda devolve cabeçalho, itens, parcelas, nota e total', async () => {
    notas.FindByVenda.mockResolvedValue({ fretePorConta: 'Sem frete' });

    await expect(service.FindVenda(ID)).resolves.toMatchObject({
      vlrTotal: '113.00',
      itens: [{ codProduto: 1 }],
      parcelas: [{ numParcela: 1 }],
      notaFiscal: { fretePorConta: 'Sem frete' },
    });
  });

  it('FindVenda lança 404 quando a venda não existe', async () => {
    repo.FindById.mockResolvedValue(null);

    await expect(service.FindVenda(ID)).rejects.toMatchObject({ status: 404 });
  });

  it('CreateVenda usa o número informado e o preço do cadastro, e baixa o estoque', async () => {
    await service.CreateVenda(PEDIDO, 7);

    expect(repo.Create).toHaveBeenCalledWith(
      expect.objectContaining({ numero: '000000001', codCliente: 1 }),
      7,
      'tx'
    );
    expect(repo.CreateItem).toHaveBeenCalledWith(
      ID,
      { codProduto: 1, quantidade: 2, valorUnitario: '50.00', desconto: '1.00', unidade: 'UN' },
      7,
      'tx'
    );
    expect(produtos.AtualizarEstoqueCusto).toHaveBeenCalledWith(
      1,
      { estoque: 3, custoMedioProd: '20.000000', custoProd: '20.000000' },
      7,
      'tx'
    );
  });

  it('CreateVenda gera a NF-e de saída e as contas a receber na mesma transação', async () => {
    await service.CreateVenda(PEDIDO, 7);

    expect(notas.Create).toHaveBeenCalledWith(
      ID,
      {
        dhEmiNfe: '2026-01-10',
        dhSaiNfe: '2026-01-10',
        fretePorConta: 'Sem frete',
        infoCompl: null,
      },
      7,
      'tx'
    );
    expect(notas.CreateItem).toHaveBeenCalledWith(
      ID,
      { codProduto: 1, quantidade: 2, valorUnitario: '50.00', desconto: '1.00' },
      7,
      'tx'
    );
    expect(contasReceber.CreateRecebimentosPorVenda).toHaveBeenCalledWith(ID, '113.00', 7, 'tx');
  });

  it.each([
    ['sem estoque suficiente', { ...PRODUTO, estoque: 1 }, 409],
    ['com estoque não informado', { ...PRODUTO, estoque: null }, 409],
    ['inativo', null, 409],
    ['sem preço de venda', { ...PRODUTO, precoVenda: null }, 400],
    ['com desconto que zera o preço', { ...PRODUTO, precoVenda: '1.00' }, 400],
  ])('CreateVenda recusa produto %s, sem gravar', async (_caso, produto, status) => {
    produtos.FindByIdForUpdate.mockResolvedValue(produto);

    await expect(service.CreateVenda(PEDIDO, 7)).rejects.toMatchObject({ status });
    expect(repo.Create).not.toHaveBeenCalled();
  });

  it('CreateVenda recusa parcelas que não fecham no total (400)', async () => {
    const pedido = { ...PEDIDO, parcelas: [{ ...PEDIDO.parcelas[0], valor: '100.00' }] };

    await expect(service.CreateVenda(pedido, 7)).rejects.toMatchObject({ status: 400 });
    expect(repo.Create).not.toHaveBeenCalled();
  });

  it('CreateVenda recusa documento já usado (409), sem gravar', async () => {
    repo.ExisteDocumento.mockResolvedValue(true);

    await expect(service.CreateVenda(PEDIDO, 7)).rejects.toMatchObject({ status: 409 });
    expect(repo.Create).not.toHaveBeenCalled();
  });

  it('ValidarChave aceita documento inédito e recusa o já usado', async () => {
    await expect(service.ValidarChave(ID)).resolves.toEqual({ valido: true });

    repo.ExisteDocumento.mockResolvedValue(true);

    await expect(service.ValidarChave(ID)).rejects.toMatchObject({ status: 409 });
  });

  it('CreateVenda recusa cliente inexistente (400)', async () => {
    clientes.FindById.mockResolvedValue(null);

    await expect(service.CreateVenda(PEDIDO, 7)).rejects.toMatchObject({ status: 400 });
  });

  it('CancelarVenda cancela venda, contas e nota e devolve o estoque, mantendo o custo', async () => {
    repo.FindById.mockResolvedValue({ ...VENDA, justificativaCancelamento: null });
    repo.Cancelar.mockResolvedValue(true);

    await service.CancelarVenda(ID, 'Desistência', 7);

    expect(repo.Cancelar).toHaveBeenCalledWith(ID, 'Desistência', 7, 'tx');
    expect(contasReceber.CancelarContasDaVenda).toHaveBeenCalledWith(ID, 'Desistência', 7, 'tx');
    expect(notas.Cancelar).toHaveBeenCalledWith(ID, 'Desistência', 7, 'tx');
    expect(produtos.AtualizarEstoqueCusto).toHaveBeenCalledWith(
      1,
      { estoque: 7, custoMedioProd: '20.000000', custoProd: '20.000000' },
      7,
      'tx'
    );
  });

  it.each([
    ['inexistente', null, 404],
    ['já cancelada', { ...VENDA, justificativaCancelamento: 'x' }, 409],
  ])('CancelarVenda recusa venda %s', async (_caso, venda, status) => {
    repo.FindById.mockResolvedValue(venda);

    await expect(service.CancelarVenda(ID, 'x', 7)).rejects.toMatchObject({ status });
    expect(repo.Cancelar).not.toHaveBeenCalled();
  });

  it('FindVenda devolve os totais e o valor líquido de cada item', async () => {
    await expect(service.FindVenda(ID)).resolves.toMatchObject({
      totalProdutos: '98.00',
      totalDescontos: '1.00',
      itens: [{ valorLiquido: '98.00' }],
    });
  });

  it('ListNotasSaida calcula o total de cada nota pelos itens da venda', async () => {
    notas.List.mockResolvedValue([VENDA]);

    const [nota] = await service.ListNotasSaida();

    expect(nota.vlrTotalNota).toBe('113.00');
  });

  it('SimularVenda calcula com o preço do cadastro, sem gravar', async () => {
    produtos.FindById.mockResolvedValue(PRODUTO);

    await expect(service.SimularVenda(PEDIDO)).resolves.toMatchObject({
      vlrTotal: '113.00',
      itens: [{ valorUnitario: '50.00', estoqueAtual: 5, estoqueResultante: 3 }],
    });
    expect(produtos.AtualizarEstoqueCusto).not.toHaveBeenCalled();
  });
  describe('venda de serviços (faturamento da OS)', () => {
    const CHAVE_SERVICO = { numero: '000000020', modelo: 'SE', serie: '01', codCliente: 1 };
    // 2 × 150,00 + 1 × 80,00 = 380,00
    const LANCAMENTO_SERVICOS = {
      cabecalho: {
        ...CHAVE_SERVICO,
        codTransp: null,
        codCondDePag: 1,
        dtEmissao: '2026-01-10',
        dtSaida: null,
        frete: '0.00',
        seguro: '0.00',
        despesas: '0.00',
        numOdS: 12,
      },
      produtos: [],
      servicos: [
        { codServico: 3, quantidade: 2, valorUnitario: '150.00' },
        { codServico: 4, quantidade: 1, valorUnitario: '80.00' },
      ],
      parcelas: [{ numParcela: 1, codFormaDePag: 1, valor: '380.00', dtVencimento: '2026-02-10' }],
      nota: { fretePorConta: null, infoCompl: 'OS 12' },
    };

    it('Lancar grava os serviços, a NFS-e e as contas, sem mexer no estoque', async () => {
      await service.Lancar(LANCAMENTO_SERVICOS, 7, 'tx' as never);

      expect(repo.Create).toHaveBeenCalledWith(
        expect.objectContaining({ ...CHAVE_SERVICO, numOdS: 12 }),
        7,
        'tx'
      );
      expect(repo.CreateServico).toHaveBeenCalledWith(
        CHAVE_SERVICO,
        { codServico: 3, quantidade: 2, valorUnitario: '150.00' },
        7,
        'tx'
      );
      expect(notasServico.Create).toHaveBeenCalledWith(
        CHAVE_SERVICO,
        { dtEmissao: '2026-01-10', infoCompl: 'OS 12' },
        7,
        'tx'
      );
      expect(notasServico.CreateItem).toHaveBeenCalledTimes(2);
      expect(notas.Create).not.toHaveBeenCalled();
      expect(repo.CreateItem).not.toHaveBeenCalled();
      expect(produtos.FindByIdForUpdate).not.toHaveBeenCalled();
      expect(contasReceber.CreateRecebimentosPorVenda).toHaveBeenCalledWith(
        CHAVE_SERVICO,
        '380.00',
        7,
        'tx'
      );
    });

    it('Lancar recusa parcelas que não fecham no total dos serviços (400)', async () => {
      const lancamento = {
        ...LANCAMENTO_SERVICOS,
        parcelas: [{ ...LANCAMENTO_SERVICOS.parcelas[0], valor: '300.00' }],
      };

      await expect(service.Lancar(lancamento, 7, 'tx' as never)).rejects.toMatchObject({
        status: 400,
      });
      expect(repo.Create).not.toHaveBeenCalled();
    });

    it('Lancar recusa venda que mistura produtos e serviços (400)', async () => {
      const lancamento = { ...LANCAMENTO_SERVICOS, produtos: PEDIDO.itens };

      await expect(service.Lancar(lancamento, 7, 'tx' as never)).rejects.toMatchObject({
        status: 400,
      });
    });

    it('Lancar de produtos usa o preço informado (o da OS) em vez do cadastro', async () => {
      await service.Lancar(
        {
          ...LANCAMENTO_SERVICOS,
          cabecalho: { ...LANCAMENTO_SERVICOS.cabecalho, modelo: '55' },
          servicos: [],
          produtos: [{ codProduto: 1, quantidade: 2, desconto: '0.00', valorUnitario: '40.00' }],
          parcelas: [{ ...LANCAMENTO_SERVICOS.parcelas[0], valor: '80.00' }],
          nota: { fretePorConta: 'Sem frete', infoCompl: null },
        },
        7,
        'tx' as never
      );

      expect(repo.CreateItem).toHaveBeenCalledWith(
        expect.objectContaining({ modelo: '55' }),
        { codProduto: 1, quantidade: 2, valorUnitario: '40.00', desconto: '0.00', unidade: 'UN' },
        7,
        'tx'
      );
      expect(produtos.AtualizarEstoqueCusto).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ estoque: 3 }),
        7,
        'tx'
      );
    });

    it('FindVenda de serviços devolve os serviços, o total e a NFS-e', async () => {
      repo.FindById.mockResolvedValue({ ...VENDA, ...CHAVE_SERVICO, tipo: 'servicos' });
      repo.ListItens.mockResolvedValue([]);
      repo.ListServicos.mockResolvedValue([
        { codServico: 3, servico: 'FORMATAÇÃO', quantidade: 2, valorUnitario: '150.00' },
      ]);
      notasServico.FindByVenda.mockResolvedValue({ infoCompl: 'OS 12' });

      await expect(service.FindVenda(CHAVE_SERVICO)).resolves.toMatchObject({
        tipo: 'servicos',
        vlrTotal: '300.00',
        servicos: [{ codServico: 3, valorTotal: '300.00' }],
        notaServico: { infoCompl: 'OS 12' },
      });
    });

    it('CancelarVenda de serviços cancela a NFS-e e não devolve estoque', async () => {
      repo.FindById.mockResolvedValue({
        ...VENDA,
        ...CHAVE_SERVICO,
        tipo: 'servicos',
        numOdS: null,
        justificativaCancelamento: null,
      });
      repo.Cancelar.mockResolvedValue(true);
      repo.ListItens.mockResolvedValue([]);

      await service.CancelarVenda(CHAVE_SERVICO, 'Erro', 7);

      expect(notasServico.Cancelar).toHaveBeenCalledWith(CHAVE_SERVICO, 'Erro', 7, 'tx');
      expect(produtos.AtualizarEstoqueCusto).not.toHaveBeenCalled();
    });

    it('CancelarVenda de OS faturada devolve a OS para "Executada"', async () => {
      repo.FindById.mockResolvedValue({ ...VENDA, numOdS: 12, justificativaCancelamento: null });
      repo.Cancelar.mockResolvedValue(true);
      ordensServico.FindById.mockResolvedValue({ numOdS: 12, situacao: 'Faturada' });

      await service.CancelarVenda(ID, 'Erro', 7);

      expect(ordensServico.AtualizarSituacao).toHaveBeenCalledWith(12, 'Executada', 7, 'tx');
    });

    it('CancelarVenda recusa venda de OS já entregue (409)', async () => {
      repo.FindById.mockResolvedValue({ ...VENDA, numOdS: 12, justificativaCancelamento: null });
      ordensServico.FindById.mockResolvedValue({ numOdS: 12, situacao: 'Entregue' });

      await expect(service.CancelarVenda(ID, 'Erro', 7)).rejects.toMatchObject({ status: 409 });
      expect(repo.Cancelar).not.toHaveBeenCalled();
    });
  });
});
