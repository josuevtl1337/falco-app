import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadMemoryDb } from "./helpers/memory-db.ts";

const db = await loadMemoryDb();
const { default: ProfitabilityModel } = await import("../models/ProfitabilityModel.ts");

describe("rentabilidad desde la base", () => {
  const categoryId = Number(db.prepare("INSERT INTO menu_category (name) VALUES ('Cafetería')").run().lastInsertRowid);
  const materialId = Number(
    db
      .prepare(
        `INSERT INTO raw_materials (name, purchase_price, purchase_quantity, purchase_unit, unit_cost)
         VALUES ('Café', 30000, 1, 'kg', 30000)`,
      )
      .run().lastInsertRowid,
  );
  const recipeId = Number(db.prepare("INSERT INTO recipes (name) VALUES ('Cortado')").run().lastInsertRowid);
  db.prepare("INSERT INTO recipe_ingredients (recipe_id, raw_material_id, quantity, unit) VALUES (?, ?, 50, 'gr')").run(
    recipeId,
    materialId,
  );
  const insertItem = db.prepare(
    "INSERT INTO menu_items (slug, name, price, category_id, recipe_id, is_active) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const cortadoId = Number(insertItem.run("cortado", "Cortado", 5000, categoryId, recipeId, 1).lastInsertRowid);
  insertItem.run("viejo", "Producto viejo", 3000, categoryId, recipeId, 0);
  db.prepare("INSERT INTO fixed_costs (name, cost_per_item, is_global, active) VALUES ('Descartables', 100, 1, 1)").run();
  db.prepare("INSERT INTO fixed_costs (name, cost_per_item, is_global, active) VALUES ('Viejo', 999, 1, 0)").run();

  const order = db.prepare("INSERT INTO orders (shift, status, total_amount, created_at) VALUES ('morning', ?, 0, ?)");
  const line = db.prepare(
    "INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, 5000, 0)",
  );
  line.run(order.run("paid", "2026-11-10 10:00:00").lastInsertRowid, cortadoId, 3);
  line.run(order.run("debt", "2026-11-11 10:00:00").lastInsertRowid, cortadoId, 2);
  line.run(order.run("cancelled", "2026-11-12 10:00:00").lastInsertRowid, cortadoId, 7);
  line.run(order.run("paid", "2026-10-30 10:00:00").lastInsertRowid, cortadoId, 9);

  const { rows, summary } = ProfitabilityModel.getProfitability(11, 2026, 0.65);

  it("solo incluye ítems activos de la carta", () => {
    assert.deepEqual(rows.map((row) => row.name), ["Cortado"]);
    assert.equal(rows[0]!.category, "Cafetería");
  });

  it("usa el costo vivo de la receta y los gastos fijos globales activos", () => {
    assert.equal(rows[0]!.recipe_cost, 1500);
    assert.equal(rows[0]!.fixed_cost, 100);
  });

  it("cuenta como vendidas las comandas pagadas y a cuenta del mes", () => {
    assert.equal(rows[0]!.units_sold, 5);
    assert.equal(summary.profit_total, 3400 * 5);
  });
});
