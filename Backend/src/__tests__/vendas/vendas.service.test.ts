import { describe, it, expect, vi, beforeEach } from 'vitest';
import { VendasService } from '../../modules/vendas/vendas.service';

const ID = { numero: '000000001', modelo: '55', serie: '01', codCliente: 1 };
const VENDA = { ...ID, frete: '10.00', seguro: '0.00', despesas: '5.00' };
const ITENS = [{ codProduto: 1, quantidade: 2, valorUnitario: '50.00', desconto: '1.00' }];

describe('VendasService', () => {
  const repo = {
    List: vi.fn(),
    FindById: vi.fn(),
    ListItens: vi.fn(),
    ListParcelas: vi.fn(),
    ExisteDocumento: vi.fn(),
  };
  let service: VendasService;

  beforeEach(() => {
    vi.resetAllMocks();
    service = new VendasService(repo as never);
  });

  it('ListVendas calcula o vlrTotal a partir dos itens', async () => {
    repo.List.mockResolvedValue([VENDA]);
    repo.ListItens.mockResolvedValue(ITENS);

    const [venda] = await service.ListVendas();

    expect(venda.vlrTotal).toBe('113.00');
  });

  it('FindVenda devolve cabeçalho, itens, parcelas e total', async () => {
    repo.FindById.mockResolvedValue(VENDA);
    repo.ListItens.mockResolvedValue(ITENS);
    repo.ListParcelas.mockResolvedValue([{ numParcela: 1 }]);

    await expect(service.FindVenda(ID)).resolves.toMatchObject({
      vlrTotal: '113.00',
      itens: ITENS,
      parcelas: [{ numParcela: 1 }],
    });
  });

  it('FindVenda lança 404 quando a venda não existe', async () => {
    repo.FindById.mockResolvedValue(null);

    await expect(service.FindVenda(ID)).rejects.toMatchObject({ status: 404 });
  });

  it('ValidarChave lança 409 quando o documento já foi usado', async () => {
    repo.ExisteDocumento.mockResolvedValue(true);

    await expect(service.ValidarChave(ID)).rejects.toMatchObject({ status: 409 });
  });

  it('ValidarChave aceita documento inédito', async () => {
    repo.ExisteDocumento.mockResolvedValue(false);

    await expect(service.ValidarChave(ID)).resolves.toEqual({ valido: true });
  });
});
