import { AppError } from '../../shared/errors/AppError';
import { WithTransaction } from '../../shared/transaction/withTransaction';
import { ProcedimentosRepository } from './procedimentos.repository';
import type { CreateProcedimentoInput, UpdateProcedimentoInput } from './procedimentos.schema';

export class ProcedimentosService {
  constructor(private readonly repo: ProcedimentosRepository = new ProcedimentosRepository()) {}

  async ListProcedimentos(limit = 50, afterId = 0) {
    return this.repo.List(limit, afterId);
  }

  async FindProcedimento(id: number) {
    const procedimento = await this.repo.FindById(id);

    if (!procedimento) {
      throw new AppError('Procedimento não encontrado.', 404);
    }

    return procedimento;
  }

  async CreateProcedimento(data: CreateProcedimentoInput, codUser: number) {
    return this.repo.Create(data, codUser);
  }

  /**
   * Procedimento já usado em OS não pode ser renomeado (a checklist das OS antigas mudaria),
   * mas o status pode: excluído (inativo) volta a entrar nas próximas OS quando reativado.
   */
  async UpdateProcedimento(id: number, data: UpdateProcedimentoInput, codUser: number) {
    const existente = await this.repo.FindById(id);

    if (!existente) {
      throw new AppError('Procedimento não encontrado.', 404);
    }

    if (existente.procedimento !== data.procedimento && (await this.repo.HasDependents(id))) {
      throw new AppError(
        'Não é possível renomear: há checagens de Ordem de Serviço vinculadas a este procedimento.',
        409
      );
    }

    const atualizado = await this.repo.Update(id, data, codUser);

    if (!atualizado) {
      throw new AppError('Procedimento não encontrado.', 404);
    }

    return atualizado;
  }

  /**
   * Exclusão é soft delete e vale mesmo com checagens vinculadas: o procedimento continua
   * nas OS já abertas e só deixa de entrar nas próximas aberturas.
   */
  async DeleteProcedimento(id: number, codUser: number) {
    const existe = await this.repo.FindById(id);

    if (!existe) {
      throw new AppError('Procedimento não encontrado.', 404);
    }

    await this.repo.Delete(id, codUser);
  }

  /**
   * Nova ordem da checklist padrão (página Procedimentos): a lista dos códigos na ordem
   * desejada. Vale para as OS abertas daqui em diante; as já abertas mantêm a sua.
   */
  async ReordenarProcedimentos(codigos: number[], codUser: number) {
    await WithTransaction(async (transaction) => {
      for (const codigo of codigos) {
        if (!(await this.repo.FindById(codigo, transaction))) {
          throw new AppError(`Procedimento ${codigo} não encontrado.`, 400);
        }
      }

      await this.repo.Reordenar(codigos, codUser, transaction);
    });
  }
}
