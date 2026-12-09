import type { Request, Response, NextFunction } from 'express';
import { FaturamentoOSService } from './faturamentoOS.service';

export class FaturamentoOSController {
  constructor(private readonly service: FaturamentoOSService = new FaturamentoOSService()) {}

  PreviaController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await this.service.Previa(Number(req.params.numOdS)));
    } catch (err) {
      next(err);
    }
  };

  GerarParcelasController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await this.service.GerarParcelas(Number(req.params.numOdS), req.body));
    } catch (err) {
      next(err);
    }
  };

  FaturarController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      res
        .status(201)
        .json(await this.service.Faturar(Number(req.params.numOdS), req.body, req.codUser!));
    } catch (err) {
      next(err);
    }
  };

  EntregarController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      res
        .status(200)
        .json(
          await this.service.Entregar(
            Number(req.params.numOdS),
            req.body.entreguePara,
            req.codUser!
          )
        );
    } catch (err) {
      next(err);
    }
  };

  CancelarController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.service.CancelarOS(
        Number(req.params.numOdS),
        req.body.justificativaCancelamento,
        req.codUser!
      );
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };
}
