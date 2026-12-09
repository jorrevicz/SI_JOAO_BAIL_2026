import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AppError } from '../../shared/errors/AppError';
import { PecasService } from '../../modules/pecas/pecas.service';

function MakeRepo(over: Partial<Record<string, ReturnType<typeof vi.fn>>> = {}) {
  return {
    List: vi.fn(),
    FindById: vi.fn(),
    Create: vi.fn(),
    Update: vi.fn(),
    Delete: vi.fn(),
    HasDependents: vi.fn(),
    ...over,
  };
}

describe('PecasService', () => {
  let repo: ReturnType<typeof MakeRepo>;
  let produtosRepo: { FindById: ReturnType<typeof vi.fn> };
  let service: PecasService;

  beforeEach(() => {
    repo = MakeRepo();
    produtosRepo = { FindById: vi.fn().mockResolvedValue({ codProd: 3, isActive: true }) };
    service = new PecasService(repo as never, produtosRepo as never);
  });

  it('FindPeca lança 404 quando não existe', async () => {
    repo.FindById.mockResolvedValue(null);

    await expect(service.FindPeca(99)).rejects.toMatchObject({ status: 404 });
  });

  it('CreatePeca delega ao repo com codUser', async () => {
    repo.Create.mockResolvedValue({ codPeca: 1 });

    await service.CreatePeca({ peca: 'Placa-mãe', codProduto: 3 }, 7);

    expect(repo.Create).toHaveBeenCalledWith({ peca: 'Placa-mãe', codProduto: 3 }, 7);
  });

  it('CreatePeca lança 400 quando o produto vinculado não existe', async () => {
    produtosRepo.FindById.mockResolvedValue(null);

    await expect(
      service.CreatePeca({ peca: 'Placa-mãe', codProduto: 99 }, 7)
    ).rejects.toMatchObject({ status: 400, message: 'Produto informado não existe.' });

    expect(repo.Create).not.toHaveBeenCalled();
  });

  it('UpdatePeca lança 400 quando o produto vinculado não existe', async () => {
    repo.HasDependents.mockResolvedValue(false);
    produtosRepo.FindById.mockResolvedValue(null);

    await expect(
      service.UpdatePeca(1, { peca: 'X', codProduto: 99, isActive: true }, 1)
    ).rejects.toMatchObject({ status: 400 });

    expect(repo.Update).not.toHaveBeenCalled();
  });

  it('UpdatePeca lança 409 quando há orçamentos/substituições vinculados', async () => {
    repo.HasDependents.mockResolvedValue(true);

    await expect(
      service.UpdatePeca(1, { peca: 'X', codProduto: 3, isActive: true }, 1)
    ).rejects.toMatchObject({
      status: 409,
    });

    expect(repo.Update).not.toHaveBeenCalled();
  });

  it('DeletePeca bloqueia quando há dependentes', async () => {
    repo.FindById.mockResolvedValue({ codPeca: 1 });
    repo.HasDependents.mockResolvedValue(true);

    await expect(service.DeletePeca(1, 1)).rejects.toBeInstanceOf(AppError);

    expect(repo.Delete).not.toHaveBeenCalled();
  });

  it('DeletePeca exclui quando não há dependentes', async () => {
    repo.FindById.mockResolvedValue({ codPeca: 1 });
    repo.HasDependents.mockResolvedValue(false);

    await service.DeletePeca(1, 5);

    expect(repo.Delete).toHaveBeenCalledWith(1, 5);
  });
});
