import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildProfitability,
  ingredientCost,
  type PIngredient,
  type ProfitabilityInput,
} from "../services/ProfitabilityService.ts";

const ingredient = (overrides: Partial<PIngredient>): PIngredient => ({
  recipe_id: 1,
  raw_material_id: 1,
  name: "Café",
  quantity: 18,
  unit: "gr",
  unit_cost: 30000,
  purchase_unit: "kg",
  ...overrides,
});

describe("costo de un ingrediente", () => {
  it("convierte gramos a la unidad de compra en kilos", () => {
    assert.equal(ingredientCost(ingredient({ quantity: 200, unit: "gr", unit_cost: 10000, purchase_unit: "kg" })), 2000);
  });

  it("convierte mililitros a litros", () => {
    assert.equal(ingredientCost(ingredient({ quantity: 50, unit: "ml", unit_cost: 2000, purchase_unit: "l" })), 100);
  });

  it("las unidades se multiplican directo", () => {
    assert.equal(ingredientCost(ingredient({ quantity: 2, unit: "unidad", unit_cost: 350, purchase_unit: "unidad" })), 700);
  });
});

function input(overrides: Partial<ProfitabilityInput> = {}): ProfitabilityInput {
  return {
    items: [
      { id: 10, name: "Cortado", category: "Cafetería", price: 5000, recipe_id: 1 },
      { id: 11, name: "Torta", category: "Pastelería", price: 4000, recipe_id: 1 },
      { id: 12, name: "Agua", category: "Bebidas", price: 2000, recipe_id: null },
      { id: 13, name: "Cortesía", category: null, price: 0, recipe_id: 1 },
    ],
    recipes: [{ id: 1, name: "Base" }],
    // 50 gr at $30.000/kg = 1500
    ingredients: [ingredient({ quantity: 50 })],
    fixedCostPerItem: 100,
    unitsSold: { 10: 100, 11: 50 },
    target: 0.65,
    ...overrides,
  };
}

describe("rentabilidad de la carta", () => {
  const { rows, summary } = buildProfitability(input());
  const byId = (id: number) => rows.find((row) => row.menu_item_id === id)!;

  it("calcula costo, ganancia y margen sobre el precio", () => {
    const cortado = byId(10);
    assert.equal(cortado.recipe_cost, 1500);
    assert.equal(cortado.fixed_cost, 100);
    assert.equal(cortado.total_cost, 1600);
    assert.equal(cortado.profit, 3400);
    assert.equal(cortado.margin, 0.68);
    assert.equal(cortado.status, "ok");
    assert.equal(cortado.profit_total, 340000);
  });

  it("marca los que no llegan al objetivo y calcula el precio que haría falta", () => {
    const torta = byId(11);
    assert.equal(torta.margin, 0.6);
    assert.equal(torta.status, "below_target");
    // 1600 / (1 - 0.65) = 4571,4 → redondeado hacia arriba a $100
    assert.equal(torta.target_price, 4600);
  });

  it("distingue ítems sin receta y sin precio", () => {
    assert.equal(byId(12).status, "no_recipe");
    assert.equal(byId(12).margin, null);
    assert.equal(byId(13).status, "no_price");
    assert.equal(byId(13).margin, null);
  });

  it("detalla los ingredientes con su peso en el costo de la receta", () => {
    assert.deepEqual(byId(10).ingredients, [
      { name: "Café", quantity: 50, unit: "gr", cost: 1500, share: 1 },
    ]);
  });

  it("ordena de peor a mejor margen y deja los sin receta al final", () => {
    assert.deepEqual(
      rows.map((row) => row.menu_item_id),
      [13, 11, 10, 12],
    );
  });

  it("resume el margen ponderado por ventas y los alertas", () => {
    // (340000 + 120000) / (500000 + 200000)
    assert.equal(summary.weighted_margin, 0.6571);
    assert.equal(summary.profit_total, 460000);
    assert.equal(summary.below_target, 1);
    assert.equal(summary.no_recipe, 1);
    assert.equal(summary.items, 4);
  });

  it("sin ventas el margen ponderado es null", () => {
    assert.equal(buildProfitability(input({ unitsSold: {} })).summary.weighted_margin, null);
  });
});
