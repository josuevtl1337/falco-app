/**
 * Menu profitability: what each item costs to make, what it sells for and what it leaves.
 *
 * Margin is always measured on the selling price: (price − cost) / price.
 * That is NOT markup ((price − cost) / cost), which is what cost_products used.
 */

export type Unit = "kg" | "gr" | "l" | "ml" | "unidad";

export interface PMenuItem {
  id: number;
  name: string;
  category: string | null;
  price: number;
  recipe_id: number | null;
}

export interface PRecipe {
  id: number;
  name: string;
}

export interface PIngredient {
  recipe_id: number;
  raw_material_id: number;
  name: string;
  quantity: number;
  unit: Unit;
  /** Cost of one purchase_unit of the raw material. */
  unit_cost: number;
  purchase_unit: Unit;
}

export interface ProfitabilityInput {
  items: PMenuItem[];
  recipes: PRecipe[];
  ingredients: PIngredient[];
  fixedCostPerItem: number;
  unitsSold: Record<number, number>;
  /** Target margin on price, 0–1. */
  target: number;
}

export type ProfitabilityStatus = "no_recipe" | "no_price" | "below_target" | "ok";

export interface IngredientBreakdown {
  name: string;
  quantity: number;
  unit: Unit;
  cost: number;
  /** Fraction of the recipe cost, 0–1. */
  share: number;
}

export interface ProfitabilityRow {
  menu_item_id: number;
  name: string;
  category: string | null;
  price: number;
  recipe_id: number | null;
  recipe_name: string | null;
  ingredients: IngredientBreakdown[];
  recipe_cost: number;
  fixed_cost: number;
  total_cost: number;
  profit: number;
  margin: number | null;
  units_sold: number;
  profit_total: number;
  target_price: number | null;
  status: ProfitabilityStatus;
}

export interface ProfitabilitySummary {
  weighted_margin: number | null;
  profit_total: number;
  below_target: number;
  no_recipe: number;
  items: number;
}

const BASE_UNITS: Record<Unit, number> = { kg: 1000, gr: 1, l: 1000, ml: 1, unidad: 1 };

function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Ingredient cost: quantity converted to the raw material's purchase unit × its unit cost. */
export function ingredientCost(ingredient: PIngredient): number {
  const quantityInBase = ingredient.quantity * (BASE_UNITS[ingredient.unit] ?? 1);
  const purchaseUnitInBase = BASE_UNITS[ingredient.purchase_unit] ?? 1;
  return round((quantityInBase / purchaseUnitInBase) * Number(ingredient.unit_cost || 0));
}

const STATUS_ORDER: Record<ProfitabilityStatus, number> = {
  no_price: 0,
  below_target: 1,
  ok: 1,
  no_recipe: 2,
};

export function buildProfitability(input: ProfitabilityInput): {
  rows: ProfitabilityRow[];
  summary: ProfitabilitySummary;
} {
  const recipeNames = new Map(input.recipes.map((recipe) => [recipe.id, recipe.name]));
  const ingredientsByRecipe = new Map<number, PIngredient[]>();
  for (const ingredient of input.ingredients) {
    const list = ingredientsByRecipe.get(ingredient.recipe_id) ?? [];
    list.push(ingredient);
    ingredientsByRecipe.set(ingredient.recipe_id, list);
  }

  const rows = input.items.map((item): ProfitabilityRow => {
    const price = Number(item.price || 0);
    const unitsSold = Number(input.unitsSold[item.id] || 0);
    const hasRecipe = item.recipe_id !== null && recipeNames.has(item.recipe_id);

    const costed = hasRecipe
      ? (ingredientsByRecipe.get(item.recipe_id!) ?? []).map((ingredient) => ({
          name: ingredient.name,
          quantity: ingredient.quantity,
          unit: ingredient.unit,
          cost: ingredientCost(ingredient),
        }))
      : [];
    const recipeCost = round(costed.reduce((acc, ingredient) => acc + ingredient.cost, 0));
    const fixedCost = hasRecipe ? round(input.fixedCostPerItem) : 0;
    const totalCost = round(recipeCost + fixedCost);
    const profit = hasRecipe ? round(price - totalCost) : 0;
    const margin = hasRecipe && price > 0 ? round(profit / price, 4) : null;

    let status: ProfitabilityStatus = "ok";
    if (!hasRecipe) status = "no_recipe";
    else if (price <= 0) status = "no_price";
    else if ((margin ?? 0) < input.target) status = "below_target";

    return {
      menu_item_id: item.id,
      name: item.name,
      category: item.category,
      price,
      recipe_id: hasRecipe ? item.recipe_id : null,
      recipe_name: hasRecipe ? recipeNames.get(item.recipe_id!) ?? null : null,
      ingredients: costed
        .map((ingredient) => ({
          ...ingredient,
          share: recipeCost > 0 ? round(ingredient.cost / recipeCost, 4) : 0,
        }))
        .sort((a, b) => b.cost - a.cost),
      recipe_cost: recipeCost,
      fixed_cost: fixedCost,
      total_cost: totalCost,
      profit,
      margin,
      units_sold: unitsSold,
      profit_total: round(profit * unitsSold),
      target_price:
        hasRecipe && input.target < 1
          ? Math.ceil(totalCost / (1 - input.target) / 100) * 100
          : null,
      status,
    };
  });

  rows.sort((a, b) => {
    const byStatus = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (byStatus !== 0) return byStatus;
    return (a.margin ?? 0) - (b.margin ?? 0);
  });

  const sold = rows.filter((row) => row.recipe_id !== null && row.units_sold > 0 && row.price > 0);
  const revenue = sold.reduce((acc, row) => acc + row.price * row.units_sold, 0);
  const profitTotal = round(sold.reduce((acc, row) => acc + row.profit_total, 0));

  return {
    rows,
    summary: {
      weighted_margin: revenue > 0 ? round(profitTotal / revenue, 4) : null,
      profit_total: profitTotal,
      below_target: rows.filter((row) => row.status === "below_target").length,
      no_recipe: rows.filter((row) => row.status === "no_recipe").length,
      items: rows.length,
    },
  };
}
