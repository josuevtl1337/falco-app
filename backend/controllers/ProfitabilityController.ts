import type { Request, Response } from "express";
import ProfitabilityModel from "../models/ProfitabilityModel.ts";

const DEFAULT_TARGET = 0.65;

class ProfitabilityController {
  /**
   * GET /api/cost-engine/profitability?month=11&year=2026&target=0.65
   */
  public getProfitability(req: Request, res: Response): void {
    try {
      const now = new Date();
      const month = parseInt(req.query.month as string) || now.getMonth() + 1;
      const year = parseInt(req.query.year as string) || now.getFullYear();
      const target = req.query.target === undefined ? DEFAULT_TARGET : Number(req.query.target);

      if (month < 1 || month > 12) {
        res.status(400).json({ error: "Mes inválido" });
        return;
      }
      if (!Number.isFinite(target) || target <= 0 || target >= 1) {
        res.status(400).json({ error: "El margen objetivo tiene que estar entre 0 y 1" });
        return;
      }

      res.json({ month, year, target, ...ProfitabilityModel.getProfitability(month, year, target) });
    } catch (error: any) {
      console.error("ProfitabilityController.getProfitability error:", error);
      res.status(500).json({ error: error?.message || "Error al calcular la rentabilidad" });
    }
  }
}

export default new ProfitabilityController();
