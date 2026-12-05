import { Router } from 'express';
import { Validate } from '../../shared/validation/validate';
import { simularVendaSchema, gerarParcelasVendaSchema, createVendaSchema } from './vendas.schema';
import { VendasController } from './vendas.controller';

// Fase 5: consultas, prévias e lançamento (sem rascunho nem edição). O número é gerado pelo
// sistema; o cancelamento vem no Lote V-3.
const VendasRouter = Router();
const controller = new VendasController();

VendasRouter.get('/', controller.ListVendasController);
VendasRouter.post('/calculo', Validate(simularVendaSchema), controller.SimularVendaController);
VendasRouter.post(
  '/parcelas',
  Validate(gerarParcelasVendaSchema),
  controller.GerarParcelasController
);
VendasRouter.get('/:numero/:modelo/:serie/:codCliente', controller.GetByIdVendaController);
VendasRouter.post('/', Validate(createVendaSchema), controller.CreateVendaController);

export default VendasRouter;
