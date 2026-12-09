export interface ExpenseRow {
  amount: number;
  category: string;
  supplier_id: number | null;
  supplier_name: string | null;
}

export interface CategorySummary {
  category: string;
  total: number;
  count: number;
  /** Fraction of the month's total, 0–1. */
  share: number;
  previousTotal: number;
}

export interface SupplierSummary {
  supplier_id: number | null;
  supplier_name: string;
  total: number;
  count: number;
}

export interface ExpenseSummary {
  total: number;
  previousTotal: number;
  byCategory: CategorySummary[];
  bySupplier: SupplierSummary[];
}

const NO_SUPPLIER = "Sin proveedor";

function sum(rows: ExpenseRow[]): number {
  return rows.reduce((acc, row) => acc + Number(row.amount || 0), 0);
}

function round(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Answers "where did the money go this month?" by category and by supplier. */
export function buildExpenseSummary(current: ExpenseRow[], previous: ExpenseRow[]): ExpenseSummary {
  const total = sum(current);

  const previousByCategory = new Map<string, number>();
  for (const row of previous) {
    previousByCategory.set(row.category, (previousByCategory.get(row.category) ?? 0) + Number(row.amount || 0));
  }

  const categories = new Map<string, { total: number; count: number }>();
  const suppliers = new Map<string, SupplierSummary>();
  for (const row of current) {
    const amount = Number(row.amount || 0);
    const category = categories.get(row.category) ?? { total: 0, count: 0 };
    category.total += amount;
    category.count += 1;
    categories.set(row.category, category);

    const key = row.supplier_id === null ? "none" : String(row.supplier_id);
    const supplier = suppliers.get(key) ?? {
      supplier_id: row.supplier_id,
      supplier_name: row.supplier_id === null ? NO_SUPPLIER : row.supplier_name ?? NO_SUPPLIER,
      total: 0,
      count: 0,
    };
    supplier.total += amount;
    supplier.count += 1;
    suppliers.set(key, supplier);
  }

  return {
    total,
    previousTotal: sum(previous),
    byCategory: [...categories.entries()]
      .map(([category, { total: categoryTotal, count }]) => ({
        category,
        total: categoryTotal,
        count,
        share: total > 0 ? round(categoryTotal / total) : 0,
        previousTotal: previousByCategory.get(category) ?? 0,
      }))
      .sort((a, b) => b.total - a.total),
    bySupplier: [...suppliers.values()].sort((a, b) => b.total - a.total),
  };
}
