import { Router } from 'express';
import { VendasController } from './vendas.controller';

// Fase 5, Lote V-1: só consultas. O lançamento (V-2) e o cancelamento (V-3) vêm depois.
const VendasRouter = Router();
const controller = new VendasController();

VendasRouter.get('/', controller.ListVendasController);
VendasRouter.get('/validar', controller.ValidarChaveController);
VendasRouter.get('/:numero/:modelo/:serie/:codCliente', controller.GetByIdVendaController);

export default VendasRouter;
