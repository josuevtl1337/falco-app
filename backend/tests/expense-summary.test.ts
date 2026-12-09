import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadMemoryDb } from "./helpers/memory-db.ts";
import { buildExpenseSummary, type ExpenseRow } from "../services/ExpenseSummaryService.ts";

const row = (
  amount: number,
  category: string,
  supplier_id: number | null = null,
  supplier_name: string | null = null,
): ExpenseRow => ({ amount, category, supplier_id, supplier_name });

describe("resumen mensual de gastos", () => {
  const current = [
    row(600, "proveedores", 1, "Perla"),
    row(200, "proveedores", 2, "Puerto Blest"),
    row(150, "servicios"),
    row(50, "otros", 1, "Perla"),
  ];
  const previous = [row(400, "proveedores", 1, "Perla"), row(100, "supermercado")];
  const summary = buildExpenseSummary(current, previous);

  it("totaliza el mes actual y el anterior", () => {
    assert.equal(summary.total, 1000);
    assert.equal(summary.previousTotal, 500);
  });

  it("agrupa por categoría con su peso y el total del mes anterior", () => {
    assert.deepEqual(summary.byCategory, [
      { category: "proveedores", total: 800, count: 2, share: 0.8, previousTotal: 400 },
      { category: "servicios", total: 150, count: 1, share: 0.15, previousTotal: 0 },
      { category: "otros", total: 50, count: 1, share: 0.05, previousTotal: 0 },
    ]);
  });

  it("agrupa por proveedor y junta lo que no tiene proveedor", () => {
    assert.deepEqual(summary.bySupplier, [
      { supplier_id: 1, supplier_name: "Perla", total: 650, count: 2 },
      { supplier_id: 2, supplier_name: "Puerto Blest", total: 200, count: 1 },
      { supplier_id: null, supplier_name: "Sin proveedor", total: 150, count: 1 },
    ]);
  });

  it("un mes sin gastos no divide por cero", () => {
    const empty = buildExpenseSummary([], previous);
    assert.equal(empty.total, 0);
    assert.deepEqual(empty.byCategory, []);
  });
});

describe("gastos con proveedor", async () => {
  const db = await loadMemoryDb();
  const { default: ReportModel } = await import("../models/ReportModel.ts");
  const activeId = Number(
    db.prepare("INSERT INTO suppliers (name) VALUES ('Perla test')").run().lastInsertRowid,
  );
  const inactiveId = Number(
    db.prepare("INSERT INTO suppliers (name, active) VALUES ('Viejo test', 0)").run().lastInsertRowid,
  );

  it("guarda el proveedor y la lista trae su nombre", () => {
    ReportModel.addExpense({ amount: 1000, category: "proveedores", date: "2026-11-03", supplier_id: activeId });
    const expense = ReportModel.getExpensesList(11, 2026).find((e: any) => e.supplier_id === activeId);
    assert.equal(expense?.supplier_name, "Perla test");
  });

  it("rechaza proveedores inactivos o inexistentes", () => {
    assert.throws(() =>
      ReportModel.addExpense({ amount: 1, category: "otros", date: "2026-11-03", supplier_id: inactiveId }),
    );
    assert.throws(() =>
      ReportModel.addExpense({ amount: 1, category: "otros", date: "2026-11-03", supplier_id: 999999 }),
    );
  });

  it("el resumen del modelo usa el mes anterior", () => {
    ReportModel.addExpense({ amount: 500, category: "proveedores", date: "2026-10-20", supplier_id: activeId });
    const summary = ReportModel.getExpenseSummary(11, 2026);
    assert.equal(summary.total, 1000);
    assert.equal(summary.previousTotal, 500);
    assert.equal(summary.bySupplier[0]?.supplier_name, "Perla test");
  });
});
