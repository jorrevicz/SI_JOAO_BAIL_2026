import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FaturamentoOSService } from '../../modules/faturamento-os/faturamentoOS.service';

vi.mock('../../shared/transaction/withTransaction', () => ({
  WithTransaction: (callback: (transaction: unknown) => unknown) => callback('tx'),
}));

const OS = {
  numOdS: 12,
  codCliente: 3,
  situacao: 'Executada',
  dtExecucao: new Date('2026-01-09T10:00:00Z'),
  isActive: true,
};

// Duas peças diferentes vinculadas ao mesmo produto viram um único item da NF-e.
const SUBSTITUICOES = [
  { codPeca: 1, qtdPeca: 1, vlrUnitarioPeca: '200.00' },
  { codPeca: 2, qtdPeca: 2, vlrUnitarioPeca: '35.00' },
];
const PECAS: Record<number, object> = {
  1: { codPeca: 1, peca: 'MEMÓRIA', codProduto: 10, produto: 'MEMÓRIA RAM' },
  2: { codPeca: 2, peca: 'PASTA', codProduto: 11, produto: 'PASTA TÉRMICA' },
};
const SERVICOS_OS = [{ codServico: 5, qtdServico: 1, vlrUnitario: '150.00' }];

const DOCUMENTO = {
  numero: '000000077',
  modelo: '55',
  serie: '01',
  codCondDePag: 1,
  dtEmissao: '2026-01-10',
  codTransp: null,
  dtSaida: null,
  fretePorConta: 'Sem frete' as const,
  infoCompl: null,
};

describe('FaturamentoOSService', () => {
  const ordens = {
    FindById: vi.fn(),
    AtualizarSituacao: vi.fn(),
    RegistrarEntrega: vi.fn(),
    Cancelar: vi.fn(),
  };
  const servicosOdS = { ListByOS: vi.fn() };
  const substituicoes = { ListByOS: vi.fn() };
  const pecas = { FindById: vi.fn() };
  const servicos = { FindById: vi.fn() };
  const clientes = { FindById: vi.fn() };
  const vendasRepo = { List: vi.fn() };
  const vendas = {
    ValidarCabecalho: vi.fn(),
    Lancar: vi.fn(),
    CancelarNaTransacao: vi.fn(),
    ParcelasDoTotal: vi.fn(),
  };
  const contasReceber = { ContarEmAbertoPorOS: vi.fn() };
  let service: FaturamentoOSService;

  beforeEach(() => {
    vi.resetAllMocks();
    ordens.FindById.mockResolvedValue(OS);
    substituicoes.ListByOS.mockResolvedValue(SUBSTITUICOES);
    servicosOdS.ListByOS.mockResolvedValue(SERVICOS_OS);
    pecas.FindById.mockImplementation(async (codPeca: number) => PECAS[codPeca]);
    servicos.FindById.mockResolvedValue({ codServico: 5, servico: 'FORMATAÇÃO' });
    clientes.FindById.mockResolvedValue({ codCliente: 3, cliente: 'ANA', codCondDePag: 4 });
    vendasRepo.List.mockResolvedValue([]);
    contasReceber.ContarEmAbertoPorOS.mockResolvedValue(0);
    service = new FaturamentoOSService(
      ordens as never,
      servicosOdS as never,
      substituicoes as never,
      pecas as never,
      servicos as never,
      clientes as never,
      vendasRepo as never,
      vendas as never,
      contasReceber as never
    );
  });

  describe('Previa', () => {
    it('separa peças (como produtos, com o preço da OS) e serviços, com os totais', async () => {
      await expect(service.Previa(12)).resolves.toMatchObject({
        numOdS: 12,
        codCliente: 3,
        cliente: 'ANA',
        codCondDePag: 4,
        pecas: {
          itens: [
            { codProduto: 10, produto: 'MEMÓRIA RAM', quantidade: 1, valorUnitario: '200.00' },
            { codProduto: 11, produto: 'PASTA TÉRMICA', quantidade: 2, valorUnitario: '35.00' },
          ],
          total: '270.00',
          venda: null,
        },
        servicos: {
          itens: [{ codServico: 5, servico: 'FORMATAÇÃO', quantidade: 1, valorUnitario: '150.00' }],
          total: '150.00',
          venda: null,
        },
      });
    });

    it('aponta a venda ativa já gerada para o grupo', async () => {
      vendasRepo.List.mockResolvedValue([
        {
          numero: '000000001',
          modelo: '55',
          serie: '01',
          codCliente: 3,
          tipo: 'produtos',
          isActive: false,
        },
        {
          numero: '000000002',
          modelo: '55',
          serie: '01',
          codCliente: 3,
          tipo: 'produtos',
          isActive: true,
        },
      ]);

      const previa = await service.Previa(12);

      expect(previa.pecas.venda).toMatchObject({ numero: '000000002' });
      expect(previa.servicos.venda).toBeNull();
    });

    it('lança 404 quando a OS não existe', async () => {
      ordens.FindById.mockResolvedValue(null);

      await expect(service.Previa(99)).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('Faturar', () => {
    it('lança a venda dos serviços com a OS de origem e não a marca faturada com peças pendentes', async () => {
      await service.Faturar(12, { ...DOCUMENTO, tipo: 'servicos', parcelas: [] }, 7);

      expect(vendas.ValidarCabecalho).toHaveBeenCalledWith(
        { numero: '000000077', modelo: '55', serie: '01', codCliente: 3 },
        expect.objectContaining({ codCondDePag: 1 })
      );
      expect(vendas.Lancar).toHaveBeenCalledWith(
        expect.objectContaining({
          cabecalho: expect.objectContaining({ numOdS: 12, codCliente: 3, frete: '0.00' }),
          produtos: [],
          servicos: [{ codServico: 5, quantidade: 1, valorUnitario: '150.00' }],
        }),
        7,
        'tx'
      );
      expect(ordens.AtualizarSituacao).not.toHaveBeenCalled();
    });

    it('marca a OS como faturada quando o último grupo é faturado', async () => {
      vendasRepo.List.mockResolvedValueOnce([]).mockResolvedValueOnce([
        { tipo: 'servicos', isActive: true },
        { tipo: 'produtos', isActive: true },
      ]);

      await service.Faturar(12, { ...DOCUMENTO, tipo: 'pecas', parcelas: [] }, 7);

      expect(vendas.Lancar).toHaveBeenCalledWith(
        expect.objectContaining({
          produtos: [
            { codProduto: 10, quantidade: 1, desconto: '0.00', valorUnitario: '200.00' },
            { codProduto: 11, quantidade: 2, desconto: '0.00', valorUnitario: '35.00' },
          ],
          servicos: [],
          nota: { fretePorConta: 'Sem frete', infoCompl: null },
        }),
        7,
        'tx'
      );
      expect(ordens.AtualizarSituacao).toHaveBeenCalledWith(12, 'Faturada', 7, 'tx');
    });

    it.each([
      ['sem execução registrada', { ...OS, situacao: 'Em execução', dtExecucao: null }],
      ['com peça aguardando aprovação', { ...OS, situacao: 'Aguardando aprovação' }],
      ['já entregue', { ...OS, situacao: 'Entregue' }],
      ['cancelada', { ...OS, situacao: 'Cancelada', isActive: false }],
    ])('recusa OS %s (409), sem lançar', async (_caso, os) => {
      ordens.FindById.mockResolvedValue(os);

      await expect(
        service.Faturar(12, { ...DOCUMENTO, tipo: 'servicos', parcelas: [] }, 7)
      ).rejects.toMatchObject({ status: 409 });
      expect(vendas.Lancar).not.toHaveBeenCalled();
    });

    it('recusa grupo vazio (400)', async () => {
      substituicoes.ListByOS.mockResolvedValue([]);

      await expect(
        service.Faturar(12, { ...DOCUMENTO, tipo: 'pecas', parcelas: [] }, 7)
      ).rejects.toMatchObject({ status: 400 });
    });

    it('recusa grupo já faturado (409)', async () => {
      vendasRepo.List.mockResolvedValue([{ tipo: 'servicos', isActive: true }]);

      await expect(
        service.Faturar(12, { ...DOCUMENTO, tipo: 'servicos', parcelas: [] }, 7)
      ).rejects.toMatchObject({ status: 409 });
    });

    it('recusa duas peças do mesmo produto com preços diferentes (400)', async () => {
      pecas.FindById.mockResolvedValue({ codPeca: 1, codProduto: 10, produto: 'MEMÓRIA RAM' });

      await expect(
        service.Faturar(12, { ...DOCUMENTO, tipo: 'pecas', parcelas: [] }, 7)
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  it('GerarParcelas calcula sobre o total do grupo', async () => {
    vendas.ParcelasDoTotal.mockResolvedValue({ parcelas: [] });

    await service.GerarParcelas(12, { tipo: 'servicos', codCondDePag: 1, dtEmissao: '2026-01-10' });

    expect(vendas.ParcelasDoTotal).toHaveBeenCalledWith(1, '150.00', '2026-01-10');
  });

  describe('Entregar', () => {
    it('registra quem retirou e marca a OS como entregue', async () => {
      ordens.FindById.mockResolvedValue({ ...OS, situacao: 'Faturada' });
      ordens.RegistrarEntrega.mockResolvedValue({ ...OS, situacao: 'Entregue' });

      await service.Entregar(12, 'ANA', 7);

      expect(ordens.RegistrarEntrega).toHaveBeenCalledWith(12, 'ANA', 'Entregue', 7);
    });

    it('recusa enquanto houver parcela a receber em aberto (409)', async () => {
      ordens.FindById.mockResolvedValue({ ...OS, situacao: 'Faturada' });
      contasReceber.ContarEmAbertoPorOS.mockResolvedValue(2);

      await expect(service.Entregar(12, 'ANA', 7)).rejects.toMatchObject({ status: 409 });
      expect(ordens.RegistrarEntrega).not.toHaveBeenCalled();
    });

    it('recusa OS não faturada (409)', async () => {
      await expect(service.Entregar(12, 'ANA', 7)).rejects.toMatchObject({ status: 409 });
      expect(ordens.RegistrarEntrega).not.toHaveBeenCalled();
    });
  });

  describe('CancelarOS', () => {
    it('cancela as vendas ativas e a OS na mesma transação', async () => {
      vendasRepo.List.mockResolvedValue([
        { numero: '000000001', modelo: '55', serie: '01', codCliente: 3, isActive: true },
        { numero: '000000002', modelo: '55', serie: '01', codCliente: 3, isActive: false },
      ]);
      ordens.Cancelar.mockResolvedValue({ ...OS, situacao: 'Cancelada' });

      await service.CancelarOS(12, 'DESISTÊNCIA', 7);

      expect(vendas.CancelarNaTransacao).toHaveBeenCalledTimes(1);
      expect(vendas.CancelarNaTransacao).toHaveBeenCalledWith(
        { numero: '000000001', modelo: '55', serie: '01', codCliente: 3 },
        'DESISTÊNCIA',
        7,
        'tx'
      );
      expect(ordens.Cancelar).toHaveBeenCalledWith(12, 'DESISTÊNCIA', 'Cancelada', 7, 'tx');
    });

    it.each([
      ['entregue', { ...OS, situacao: 'Entregue' }],
      ['já cancelada', { ...OS, situacao: 'Cancelada', isActive: false }],
    ])('recusa OS %s (409)', async (_caso, os) => {
      ordens.FindById.mockResolvedValue(os);

      await expect(service.CancelarOS(12, 'X', 7)).rejects.toMatchObject({ status: 409 });
      expect(ordens.Cancelar).not.toHaveBeenCalled();
    });
  });
});
