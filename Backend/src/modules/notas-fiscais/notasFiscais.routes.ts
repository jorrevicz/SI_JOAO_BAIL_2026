import { Router } from 'express';
import { NotasFiscaisController } from './notasFiscais.controller';

// NF-e de entrada da compra: só consultas. A nota é gerada automaticamente com o lançamento
// da compra (`POST /api/compras`) e cancelada junto com ela (`PATCH /api/compras/.../cancelar`)
// — não há geração, prévia de impostos, edição nem cancelamento avulsos. A consulta pela
// chave é também a consulta da compra lançada (a compra não tem consulta própria). A nota é
// identificada pelas mesmas chaves da compra (mesmo segmento de rota).
const NotasFiscaisRouter = Router();
const controller = new NotasFiscaisController();

const ID_PATH = '/:numero/:modelo/:serie/:codFornecedor';

NotasFiscaisRouter.get ( '/',     controller.ListNotasFiscaisController  );
NotasFiscaisRouter.get ( ID_PATH, controller.GetByIdNotaFiscalController );

export default NotasFiscaisRouter;
