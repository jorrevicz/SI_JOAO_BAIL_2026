import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../shared/transaction/withTransaction', () => ({
  WithTransaction: (callback: (transaction: unknown) => unknown) => callback({}),
}));
import { ProcedimentosService } from '../../modules/procedimentos/procedimentos.service';

function MakeRepo(over: Partial<Record<string, ReturnType<typeof vi.fn>>> = {}) {
  return {
    List: vi.fn(),
    FindById: vi.fn(),
    Create: vi.fn(),
    Update: vi.fn(),
    Delete: vi.fn(),
    HasDependents: vi.fn(),
    Reordenar: vi.fn(),
    ...over,
  };
}

describe('ProcedimentosService', () => {
  let repo: ReturnType<typeof MakeRepo>;
  let service: ProcedimentosService;

  beforeEach(() => {
    repo = MakeRepo();
    service = new ProcedimentosService(repo as never);
  });

  it('FindProcedimento lança 404 quando não existe', async () => {
    repo.FindById.mockResolvedValue(null);

    await expect(service.FindProcedimento(99)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('CreateProcedimento delega ao repo com codUser', async () => {
    repo.Create.mockResolvedValue({ codProcedimento: 1 });

    await service.CreateProcedimento({ procedimento: 'Há lacres?' }, 7);

    expect(repo.Create).toHaveBeenCalledWith({ procedimento: 'Há lacres?' }, 7);
  });

  it('UpdateProcedimento lança 404 quando o registro não existe', async () => {
    repo.FindById.mockResolvedValue(null);

    await expect(
      service.UpdateProcedimento(99, { procedimento: 'X', isActive: true }, 1)
    ).rejects.toMatchObject({ status: 404 });
  });

  it('UpdateProcedimento recusa renomear procedimento já usado em OS (409)', async () => {
    repo.FindById.mockResolvedValue({ codProcedimento: 1, procedimento: 'Original' });
    repo.HasDependents.mockResolvedValue(true);

    await expect(
      service.UpdateProcedimento(1, { procedimento: 'X', isActive: true }, 1)
    ).rejects.toMatchObject({ status: 409 });

    expect(repo.Update).not.toHaveBeenCalled();
  });

  it('UpdateProcedimento reativa procedimento excluído mesmo usado em OS', async () => {
    repo.FindById.mockResolvedValue({
      codProcedimento: 1,
      procedimento: 'Lacres',
      isActive: false,
    });
    repo.HasDependents.mockResolvedValue(true);
    repo.Update.mockResolvedValue({ codProcedimento: 1, isActive: true });

    await service.UpdateProcedimento(1, { procedimento: 'Lacres', isActive: true }, 7);

    expect(repo.Update).toHaveBeenCalledWith(1, { procedimento: 'Lacres', isActive: true }, 7);
  });

  it('DeleteProcedimento lança 404 quando não existe', async () => {
    repo.FindById.mockResolvedValue(null);

    await expect(service.DeleteProcedimento(99, 1)).rejects.toMatchObject({ status: 404 });
  });

  it('DeleteProcedimento exclui (soft delete) mesmo usado em OS: ele fica nas OS já abertas', async () => {
    repo.FindById.mockResolvedValue({ codProcedimento: 1 });
    repo.HasDependents.mockResolvedValue(true);

    await service.DeleteProcedimento(1, 1);

    expect(repo.Delete).toHaveBeenCalledWith(1, 1);
  });

  it('DeleteProcedimento exclui quando não há dependentes', async () => {
    repo.FindById.mockResolvedValue({ codProcedimento: 1 });
    repo.HasDependents.mockResolvedValue(false);

    await service.DeleteProcedimento(1, 5);

    expect(repo.Delete).toHaveBeenCalledWith(1, 5);
  });

  it('ReordenarProcedimentos grava a nova ordem da lista', async () => {
    repo.FindById.mockResolvedValue({ codProcedimento: 1 });

    await service.ReordenarProcedimentos([3, 1, 2], 7);

    expect(repo.Reordenar).toHaveBeenCalledWith([3, 1, 2], 7, {});
  });

  it('ReordenarProcedimentos recusa procedimento inexistente (400)', async () => {
    repo.FindById.mockResolvedValue(null);

    await expect(service.ReordenarProcedimentos([99], 7)).rejects.toMatchObject({ status: 400 });
    expect(repo.Reordenar).not.toHaveBeenCalled();
  });
});
