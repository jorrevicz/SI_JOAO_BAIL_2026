import type { Request, Response, NextFunction } from 'express';
import { VendasService } from './vendas.service';
import type { VendaId } from './vendas.repository';
import { chaveVendaSchema } from './vendas.schema';

function ExtrairId(req: Request): VendaId {
  return {
    numero: String(req.params.numero),
    modelo: String(req.params.modelo),
    serie: String(req.params.serie),
    codCliente: Number(req.params.codCliente),
  };
}

export class VendasController {
  constructor(private readonly service: VendasService = new VendasService()) {}

  ListVendasController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limit = Math.min(Number(req.query.limit) || 50, 100);

      const { afterNumero, afterModelo, afterSerie, afterCodCliente, codCliente } = req.query;
      const afterCursor =
        afterNumero && afterModelo && afterSerie && afterCodCliente
          ? {
              numero: String(afterNumero),
              modelo: String(afterModelo),
              serie: String(afterSerie),
              codCliente: Number(afterCodCliente),
            }
          : undefined;

      const filtros = {
        codCliente: Number(codCliente) || undefined,
        numOdS: Number(req.query.numOdS) || undefined,
      };

      res.status(200).json(await this.service.ListVendas(limit, afterCursor, filtros));
    } catch (err) {
      next(err);
    }
  };

  ListNotasSaidaController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limit = Math.min(Number(req.query.limit) || 50, 100);
      const filtros = { codCliente: Number(req.query.codCliente) || undefined };

      res.status(200).json(await this.service.ListNotasSaida(limit, filtros));
    } catch (err) {
      next(err);
    }
  };

  ListNotasServicoController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limit = Math.min(Number(req.query.limit) || 50, 100);
      const filtros = {
        codCliente: Number(req.query.codCliente) || undefined,
        numOdS: Number(req.query.numOdS) || undefined,
      };

      res.status(200).json(await this.service.ListNotasServico(limit, filtros));
    } catch (err) {
      next(err);
    }
  };

  ValidarChaveController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const resultado = chaveVendaSchema.safeParse(req.query);

      if (!resultado.success) {
        const erros: Record<string, string> = {};

        for (const issue of resultado.error.issues) {
          erros[String(issue.path[0] ?? '_')] ??= issue.message;
        }

        const mensagem = resultado.error.issues.map((issue) => issue.message).join('; ');

        res.status(400).json({ mensagem, erros });
        return;
      }

      res.status(200).json(await this.service.ValidarChave(resultado.data));
    } catch (err) {
      next(err);
    }
  };

  SimularVendaController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await this.service.SimularVenda(req.body));
    } catch (err) {
      next(err);
    }
  };

  GerarParcelasController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await this.service.GerarParcelas(req.body));
    } catch (err) {
      next(err);
    }
  };

  CreateVendaController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.status(201).json(await this.service.CreateVenda(req.body, req.codUser!));
    } catch (err) {
      next(err);
    }
  };

  GetByIdVendaController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await this.service.FindVenda(ExtrairId(req)));
    } catch (err) {
      next(err);
    }
  };

  CancelarVendaController = async (req: Request, res: Response, next: NextFunction) => {
    try {
      res
        .status(200)
        .json(
          await this.service.CancelarVenda(
            ExtrairId(req),
            req.body.justificativaCancelamento,
            req.codUser!
          )
        );
    } catch (err) {
      next(err);
    }
  };
}
