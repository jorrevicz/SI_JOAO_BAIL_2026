import { Router } from 'express';
import { Validate } from '../../shared/validation/validate';
import { simularVendaSchema, gerarParcelasVendaSchema, createVendaSchema } from './vendas.schema';
import { cancelarCompraSchema } from '../compras/compras.schema';
import { VendasController } from './vendas.controller';

// Fase 5: consultas, prévias, lançamento (sem rascunho nem edição; o número é informado
// pelo usuário) e cancelamento.
const VendasRouter = Router();
const controller = new VendasController();

VendasRouter.get('/', controller.ListVendasController);
VendasRouter.get('/validar', controller.ValidarChaveController);
VendasRouter.post('/calculo', Validate(simularVendaSchema), controller.SimularVendaController);
VendasRouter.post(
  '/parcelas',
  Validate(gerarParcelasVendaSchema),
  controller.GerarParcelasController
);
VendasRouter.get('/:numero/:modelo/:serie/:codCliente', controller.GetByIdVendaController);
VendasRouter.post('/', Validate(createVendaSchema), controller.CreateVendaController);
// A justificativa segue a mesma regra do cancelamento de compra.
VendasRouter.patch(
  '/:numero/:modelo/:serie/:codCliente/cancelar',
  Validate(cancelarCompraSchema),
  controller.CancelarVendaController
);

export default VendasRouter;
