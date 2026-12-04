import { Router } from 'express';
import { Validate } from '../../shared/validation/validate';
import { calcularTotalContaSchema, baixarContaAReceberSchema } from './contasReceber.schema';
import { ContasReceberController } from './contasReceber.controller';

const ContasReceberRouter = Router();
const controller = new ContasReceberController();

const ID_PATH = '/:numero/:modelo/:serie/:codCliente/:parcela';

ContasReceberRouter.get('/', controller.ListContasController);
ContasReceberRouter.get('/validar', controller.ValidarChaveController);
ContasReceberRouter.post(
  '/calcular',
  Validate(calcularTotalContaSchema),
  controller.CalcularTotalController
);
ContasReceberRouter.get(ID_PATH, controller.GetByIdContasController);
ContasReceberRouter.post(
  `${ID_PATH}/baixar/previa`,
  Validate(baixarContaAReceberSchema),
  controller.PreviaBaixaController
);
ContasReceberRouter.patch(
  `${ID_PATH}/baixar`,
  Validate(baixarContaAReceberSchema),
  controller.BaixarContaController
);

// Sem cadastro nem cancelamento por aqui: a conta é gerada e cancelada só pela origem.

export default ContasReceberRouter;
