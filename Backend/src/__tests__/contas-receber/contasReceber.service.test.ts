import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ContasReceberService } from '../../modules/contas-receber/contasReceber.service';
import type { ContaAReceberId } from '../../modules/contas-receber/contasReceber.repository';

const ID_TESTE: ContaAReceberId = {
  numero: '000000001',
  modelo: '01',
  serie: '01',
  codCliente: 1,
  parcela: 1,
};

const CONTA_ABERTA = {
  ...ID_TESTE,
  dtVencimento: '2026-01-10',
  valor: '100.00',
  juro: '2.00',
  multa: '0.00',
  desconto: '0.00',
  valorBaixa: null,
  dtBaixa: null,
  isActive: true,
};

function MakeRepo() {
  return {
    List: vi.fn(),
    FindById: vi.fn(),
    ExisteDocumento: vi.fn(),
    Create: vi.fn(),
    Baixar: vi.fn(),
    ListAtivasPorDocumento: vi.fn(),
    Cancelar: vi.fn(),
  };
}

const CHAVE_VENDA_OS = { numero: '000000050', modelo: 'SE', serie: '01', codCliente: 3 };
const VENDA_OS = { ...CHAVE_VENDA_OS, numOdS: 12, isActive: true };

describe('ContasReceberService', () => {
  let repo: ReturnType<typeof MakeRepo>;
  let service: ContasReceberService;
  const vendas = { FindById: vi.fn(), ListParcelas: vi.fn() };
  const condicoes = { FindById: vi.fn() };

  beforeEach(() => {
    repo = MakeRepo();
    vendas.FindById.mockReset().mockResolvedValue(null);
    condicoes.FindById.mockReset();
    service = new ContasReceberService(repo as never, vendas as never, condicoes as never);
  });

  it('FindConta lança 404 quando a conta não existe', async () => {
    repo.FindById.mockResolvedValue(null);

    await expect(service.FindConta(ID_TESTE)).rejects.toMatchObject({ status: 404 });
  });

  it('PreviaBaixa mantém multa e desconto gravados e informa a situação, sem gravar', async () => {
    repo.FindById.mockResolvedValue(CONTA_ABERTA);

    await expect(service.PreviaBaixa(ID_TESTE, '2026-01-11')).resolves.toEqual({
      multa: '0.00',
      desconto: '0.00',
      vlrTotal: '102.00',
      diferenca: '0.00',
      situacao: 'atrasada',
    });
    expect(repo.Baixar).not.toHaveBeenCalled();
  });

  it.each([
    ['2026-01-11', '2.00', '0.00', 'atrasada'],
    ['2026-01-09', '0.00', '5.00', 'antecipada'],
  ])(
    'PreviaBaixa em %s aplica os percentuais da condição da venda',
    async (dtBaixa, multa, desconto, situacao) => {
      repo.FindById.mockResolvedValue(CONTA_ABERTA);
      vendas.FindById.mockResolvedValue({ codCondDePag: 3 });
      condicoes.FindById.mockResolvedValue({ multaCondPag: '2.00', descontoCondPag: '5.00' });

      await expect(service.PreviaBaixa(ID_TESTE, dtBaixa)).resolves.toMatchObject({
        multa,
        desconto,
        situacao,
      });
    }
  );

  it('BaixarConta grava a data e o valor total como valor da baixa', async () => {
    repo.FindById.mockResolvedValue(CONTA_ABERTA);
    repo.Baixar.mockResolvedValue({ ...CONTA_ABERTA, dtBaixa: '2026-01-10' });

    await service.BaixarConta(ID_TESTE, '2026-01-10', 7);

    expect(repo.Baixar).toHaveBeenCalledWith(
      ID_TESTE,
      { dtBaixa: '2026-01-10', multa: '0.00', desconto: '0.00', valorBaixa: '102.00' },
      7
    );
  });

  it.each([
    ['não existe', null, 404],
    ['está cancelada', { ...CONTA_ABERTA, isActive: false }, 409],
    ['já foi baixada', { ...CONTA_ABERTA, dtBaixa: '2026-01-09' }, 409],
  ])('BaixarConta recusa a conta que %s', async (_caso, conta, status) => {
    repo.FindById.mockResolvedValue(conta);

    await expect(service.BaixarConta(ID_TESTE, '2026-01-10', 1)).rejects.toMatchObject({
      status,
    });
    expect(repo.Baixar).not.toHaveBeenCalled();
  });

  it('BaixarConta responde 409 se a conta for baixada entre a leitura e a gravação', async () => {
    repo.FindById.mockResolvedValue(CONTA_ABERTA);
    repo.Baixar.mockResolvedValue(null);

    await expect(service.BaixarConta(ID_TESTE, '2026-01-10', 1)).rejects.toMatchObject({
      status: 409,
    });
  });

  describe('CreateRecebimentosPorVenda', () => {
    it('gera uma conta por parcela e copia a OS de origem da venda', async () => {
      vendas.FindById.mockResolvedValue({ ...VENDA_OS, codCondDePag: 1 });
      vendas.ListParcelas.mockResolvedValue([
        { numParcela: 1, codFormaDePag: 2, dtVencimento: '2026-02-10', valor: '60.00' },
        { numParcela: 2, codFormaDePag: 2, dtVencimento: '2026-03-10', valor: '40.00' },
      ]);
      condicoes.FindById.mockResolvedValue({ juroCondPag: '0.00' });

      await service.CreateRecebimentosPorVenda(CHAVE_VENDA_OS, '100.00', 7, 'tx' as never);

      expect(repo.Create).toHaveBeenCalledTimes(2);
      expect(repo.Create).toHaveBeenCalledWith(
        expect.objectContaining({ ...CHAVE_VENDA_OS, parcela: 1, valor: '60.00', numOdS: 12 }),
        7,
        'tx'
      );
    });

    it('deixa a OS nula na venda avulsa', async () => {
      vendas.FindById.mockResolvedValue({ ...VENDA_OS, numOdS: null, codCondDePag: 1 });
      vendas.ListParcelas.mockResolvedValue([
        { numParcela: 1, codFormaDePag: 2, dtVencimento: '2026-02-10', valor: '100.00' },
      ]);
      condicoes.FindById.mockResolvedValue({ juroCondPag: '0.00' });

      await service.CreateRecebimentosPorVenda(CHAVE_VENDA_OS, '100.00', 7, 'tx' as never);

      expect(repo.Create).toHaveBeenCalledWith(expect.objectContaining({ numOdS: null }), 7, 'tx');
    });
  });

  describe('CancelarContasDaVenda', () => {
    const VENDA_ID = { numero: '000000001', modelo: '55', serie: '01', codCliente: 1 };

    it('recusa enquanto a venda está ativa (409)', async () => {
      vendas.FindById.mockResolvedValue({ isActive: true });

      await expect(service.CancelarContasDaVenda(VENDA_ID, 'x', 1)).rejects.toMatchObject({
        status: 409,
      });
    });

    it('recusa se alguma parcela já foi recebida (409), sem cancelar nenhuma', async () => {
      vendas.FindById.mockResolvedValue({ isActive: false });
      repo.ListAtivasPorDocumento.mockResolvedValue([
        CONTA_ABERTA,
        { ...CONTA_ABERTA, parcela: 2, dtBaixa: '2026-01-09' },
      ]);

      await expect(service.CancelarContasDaVenda(VENDA_ID, 'x', 1)).rejects.toMatchObject({
        status: 409,
      });
      expect(repo.Cancelar).not.toHaveBeenCalled();
    });

    it('cancela cada parcela pela chave completa', async () => {
      vendas.FindById.mockResolvedValue({ isActive: false });
      repo.ListAtivasPorDocumento.mockResolvedValue([CONTA_ABERTA]);
      repo.Cancelar.mockResolvedValue(CONTA_ABERTA);

      await service.CancelarContasDaVenda(VENDA_ID, 'x', 7);

      expect(repo.Cancelar).toHaveBeenCalledWith(ID_TESTE, 'x', 7, undefined);
    });
  });

  it('ValidarChave lança 409 quando o documento já existe', async () => {
    repo.ExisteDocumento.mockResolvedValue(true);

    await expect(service.ValidarChave(ID_TESTE)).rejects.toMatchObject({ status: 409 });
  });

  it('ValidarChave resolve quando o documento é inédito', async () => {
    repo.ExisteDocumento.mockResolvedValue(false);

    await expect(service.ValidarChave(ID_TESTE)).resolves.toEqual({ valido: true });
  });
});
