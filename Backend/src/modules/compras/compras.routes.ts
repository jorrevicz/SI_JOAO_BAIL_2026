import { Router } from 'express';
import { Validate } from '../../shared/validation/validate';
import
{
    simularCompraSchema,
    gerarParcelasSchema,
    createCompraSchema,
    cancelarCompraSchema,
} from './compras.schema';
import { ComprasController } from './compras.controller';

// Fase 4 — listagem, validação da chave, prévias, cadastro já lançado (a compra não tem
// rascunho nem edição; o lançamento gera as contas a pagar e a NF-e) e cancelamento (soft
// delete da compra, que cancela junto as contas e a nota). Cancelar é operação dedicada
// (PATCH) — mesmo padrão de Contas a Pagar/Receber.
//
// A consulta da compra pela chave está desativada: a compra lançada é consultada pela NF-e
// (`GET /api/notas-fiscais/:numero/:modelo/:serie/:codFornecedor`). Rota e controller ficam
// comentados, não apagados, enquanto a mudança se consolida.
const ComprasRouter = Router();
const controller = new ComprasController();

const ID_PATH = '/:numero/:modelo/:serie/:codForn';

ComprasRouter.get    ( '/',                       controller.ListComprasController   );
ComprasRouter.get    ( '/validar',                controller.ValidarChaveController  );
ComprasRouter.post   ( '/calculo',                Validate ( simularCompraSchema ),  controller.SimularCompraController  );
ComprasRouter.post   ( '/parcelas',               Validate ( gerarParcelasSchema ),  controller.GerarParcelasController  );
// ComprasRouter.get    ( ID_PATH,                   controller.GetByIdCompraController );
ComprasRouter.post   ( '/',                       Validate ( createCompraSchema ),   controller.CreateCompraController   );
ComprasRouter.patch  ( `${ ID_PATH }/cancelar`,   Validate ( cancelarCompraSchema ), controller.CancelarCompraController );

export default ComprasRouter;
