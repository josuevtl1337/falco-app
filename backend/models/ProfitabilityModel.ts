import db from "../db.ts";
import {
  buildProfitability,
  type PIngredient,
  type PMenuItem,
  type PRecipe,
} from "../services/ProfitabilityService.ts";

class ProfitabilityModel {
  /**
   * Menu profitability for a month. The selling price is menu_items.price (what the
   * business actually charges); recipe costs are recomputed from current raw material costs.
   */
  public getProfitability(month: number, year: number, target: number) {
    const items = db
      .prepare(
        `SELECT mi.id, mi.name, mc.name AS category, mi.price, mi.recipe_id
         FROM menu_items mi
         LEFT JOIN menu_category mc ON mc.category_id = mi.category_id
         WHERE mi.is_active = 1`,
      )
      .all() as PMenuItem[];

    const recipes = db.prepare(`SELECT id, name FROM recipes`).all() as PRecipe[];

    const ingredients = db
      .prepare(
        `SELECT ri.recipe_id, ri.raw_material_id, rm.name, ri.quantity, ri.unit,
                rm.unit_cost, rm.purchase_unit
         FROM recipe_ingredients ri
         JOIN raw_materials rm ON rm.id = ri.raw_material_id`,
      )
      .all() as PIngredient[];

    // Per-minute fixed costs are not applied: menu items have no preparation time.
    const fixed = db
      .prepare(
        `SELECT COALESCE(SUM(cost_per_item), 0) AS total
         FROM fixed_costs
         WHERE active = 1 AND is_global = 1`,
      )
      .get() as { total: number };

    const period = `${year}-${String(month).padStart(2, "0")}`;
    const sales = db
      .prepare(
        `SELECT oi.menu_item_id, SUM(oi.quantity) AS units
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status IN ('paid', 'debt')
           AND strftime('%Y-%m', o.created_at) = ?
         GROUP BY oi.menu_item_id`,
      )
      .all(period) as Array<{ menu_item_id: number; units: number }>;

    const unitsSold: Record<number, number> = {};
    for (const sale of sales) unitsSold[sale.menu_item_id] = Number(sale.units || 0);

    return buildProfitability({
      items,
      recipes,
      ingredients,
      fixedCostPerItem: Number(fixed.total || 0),
      unitsSold,
      target,
    });
  }
}

export default new ProfitabilityModel();
