import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { loadMemoryDb } from "./helpers/memory-db.ts";

const db = await loadMemoryDb();
const { StockModel } = await import("../models/StockModel.ts");

let productId: number;
let menuItemId: number;

function seed(): void {
  db.exec(`
    DELETE FROM stock_movements; DELETE FROM stock_menu_item_map; DELETE FROM stock_products;
    DELETE FROM order_items; DELETE FROM orders; DELETE FROM menu_items;
  `);
  menuItemId = Number(
    db.prepare("INSERT INTO menu_items (slug, name, price) VALUES ('medialuna', 'Medialuna', 2300)").run()
      .lastInsertRowid,
  );
  productId = Number(StockModel.create({ name: "Medialunas", current_stock: 10, alert_threshold: 20 }).id);
  StockModel.setMappings(productId, [menuItemId]);
  StockModel.adjustStock(productId, 12, "Conteo inicial");
}

function createOrderWithMedialuna(): number {
  const orderId = Number(
    db.prepare("INSERT INTO orders (shift, status, total_amount) VALUES ('morning', 'open', 2300)").run()
      .lastInsertRowid,
  );
  db.prepare(
    "INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price, subtotal) VALUES (?, ?, 1, 2300, 2300)",
  ).run(orderId, menuItemId);
  return orderId;
}

describe("borrado lógico de productos de stock", () => {
  beforeEach(seed);

  it("oculta el producto de listas y alertas y le quita los vínculos con la carta", () => {
    assert.equal(StockModel.softDelete(productId), true);
    assert.equal(StockModel.getAll().some((p) => p.id === productId), false);
    assert.equal(StockModel.getActive().some((p) => p.id === productId), false);
    assert.equal(StockModel.getLowStockAlerts().some((p) => p.id === productId), false);
    assert.deepEqual(StockModel.getMappingsByProductId(productId), []);
  });

  it("conserva el historial de movimientos", () => {
    StockModel.softDelete(productId);
    assert.equal(StockModel.getAllMovements().some((m) => m.stock_product_id === productId), true);
  });

  it("una comanda ya no descuenta stock de un producto borrado", () => {
    StockModel.softDelete(productId);
    db.prepare("INSERT INTO stock_menu_item_map (stock_product_id, menu_item_id) VALUES (?, ?)").run(
      productId,
      menuItemId,
    );
    StockModel.deductStockForOrder(createOrderWithMedialuna());
    assert.equal(StockModel.getById(productId)?.current_stock, 12);
  });

  it("crear un producto con el nombre de uno borrado lo restaura", () => {
    StockModel.softDelete(productId);
    const restored = StockModel.create({ name: "Medialunas", current_stock: 3, alert_threshold: 4 });
    assert.equal(Number(restored.id), productId);
    const product = StockModel.getById(productId) as unknown as Record<string, unknown>;
    assert.equal(product.deleted_at, null);
    assert.equal(product.active, 1);
    assert.equal(product.current_stock, 3);
    assert.equal(product.alert_threshold, 4);
  });

  it("devuelve false si el producto no existe o ya estaba borrado", () => {
    assert.equal(StockModel.softDelete(999999), false);
    StockModel.softDelete(productId);
    assert.equal(StockModel.softDelete(productId), false);
  });

  it("restaurar con otra cantidad deja el cambio en el historial", () => {
    StockModel.softDelete(productId);
    StockModel.create({ name: "Medialunas", current_stock: 3, alert_threshold: 4 });
    const last = db
      .prepare("SELECT quantity_change, previous_stock, new_stock FROM stock_movements WHERE stock_product_id = ? ORDER BY id DESC LIMIT 1")
      .get(productId) as Record<string, number>;
    assert.deepEqual({ ...last }, { quantity_change: -9, previous_stock: 12, new_stock: 3 });
  });

  it("se puede renombrar otro producto con el nombre de uno borrado", () => {
    StockModel.softDelete(productId);
    const otherId = Number(StockModel.create({ name: "Medialuna", current_stock: 1, alert_threshold: 1 }).id);
    StockModel.update(otherId, { name: "Medialunas", alert_threshold: 1 });
    assert.equal(StockModel.getById(otherId)?.name, "Medialunas");
    assert.notEqual(StockModel.getById(productId)?.name, "Medialunas");
  });
});
