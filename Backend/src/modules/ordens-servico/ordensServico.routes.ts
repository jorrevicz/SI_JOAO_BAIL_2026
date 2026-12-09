import { Router } from 'express';
import { Validate } from '../../shared/validation/validate';
import {
  abrirOrdemServicoSchema,
  definirProcedimentosSchema,
  registrarDiagnosticoSchema,
  registrarExecucaoSchema,
  registrarSubstituicaoPecasSchema,
} from './ordensServico.schema';
import { OrdensServicoController } from './ordensServico.controller';
import {
  faturarOSSchema,
  parcelasFaturamentoSchema,
  entregarOSSchema,
  cancelarOSSchema,
} from '../faturamento-os/faturamentoOS.schema';
import { FaturamentoOSController } from '../faturamento-os/faturamentoOS.controller';

const OrdensServicoRouter = Router();
const controller = new OrdensServicoController();
const faturamento = new FaturamentoOSController();

OrdensServicoRouter.get('/', controller.ListOrdensServicoController);
OrdensServicoRouter.get('/:numOdS', controller.GetByIdOrdensServicoController);
OrdensServicoRouter.post(
  '/',
  Validate(abrirOrdemServicoSchema),
  controller.AbrirOrdemServicoController
);
OrdensServicoRouter.delete('/:numOdS', controller.RemoveOrdemServicoController);
OrdensServicoRouter.patch(
  '/:numOdS/procedimentos',
  Validate(definirProcedimentosSchema),
  controller.DefinirProcedimentosController
);
OrdensServicoRouter.patch(
  '/:numOdS/diagnostico',
  Validate(registrarDiagnosticoSchema),
  controller.RegistrarDiagnosticoController
);
OrdensServicoRouter.patch(
  '/:numOdS/execucao',
  Validate(registrarExecucaoSchema),
  controller.RegistrarExecucaoController
);
OrdensServicoRouter.patch(
  '/:numOdS/orcamento-pecas/:codPeca/aprovar',
  controller.AprovarOrcamentoPecaController
);
OrdensServicoRouter.patch(
  '/:numOdS/orcamento-pecas/:codPeca/reprovar',
  controller.ReprovarOrcamentoPecaController
);
OrdensServicoRouter.patch(
  '/:numOdS/substituicao-pecas',
  Validate(registrarSubstituicaoPecasSchema),
  controller.RegistrarSubstituicaoPecasController
);

// Lote OS-C: faturamento pelo módulo de Vendas (uma venda das peças e uma dos serviços),
// entrega e cancelamento.
OrdensServicoRouter.get('/:numOdS/faturamento', faturamento.PreviaController);
OrdensServicoRouter.post(
  '/:numOdS/faturamento/parcelas',
  Validate(parcelasFaturamentoSchema),
  faturamento.GerarParcelasController
);
OrdensServicoRouter.post(
  '/:numOdS/faturamento',
  Validate(faturarOSSchema),
  faturamento.FaturarController
);
OrdensServicoRouter.patch(
  '/:numOdS/entrega',
  Validate(entregarOSSchema),
  faturamento.EntregarController
);
OrdensServicoRouter.patch(
  '/:numOdS/cancelar',
  Validate(cancelarOSSchema),
  faturamento.CancelarController
);

export default OrdensServicoRouter;
