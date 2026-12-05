# POS Falco: cinco módulos (plan de implementación)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apagar calibración, arreglar pagos parciales y sumar ajustes de cuenta, borrado lógico de stock, proveedores y resumen por categoría en gastos, y una pantalla de rentabilidad de la carta.

**Architecture:** Backend Express + better-sqlite3. Las columnas nuevas se agregan en `backend/db.ts`, y cada módulo que toca una tabla replicada suma una versión en `backend/sync/migrations.ts` que refresca los triggers de sync. La lógica nueva se testea con `node --test` contra una base `:memory:` que recibe el esquema completo de `db.ts`, gracias a `FALCO_DB_PATH`. El front es React + shadcn en `src/modules/*`.

**Tech Stack:** TypeScript, Express 5, better-sqlite3, node:test con tsx, React, Vite, shadcn/ui y sonner.

**Spec:** `docs/superpowers/specs/2026-12-04-pos-cinco-modulos-design.md`

## Global Constraints

- Conventional commits, sin líneas de atribución de IA.
- No correr builds después de los cambios. Los tests del backend sí se corren: `cd backend && npm test`.
- No tocar `post-log.json`, `pre-log.json`, `yarn.lock` ni los `.DS_Store`. Usar siempre `git add` con rutas explícitas.
- No crear tablas replicadas nuevas (la nube tiene una lista blanca en `allowed_entities`).
- Nunca correr tests ni el servidor contra `backend/app.db` real. Tests: `FALCO_DB_PATH=:memory:`. Prueba manual: copia en el scratchpad, con el servidor lanzado desde esa carpeta (`FALCO_DB_PATH` + cwd ahí, sin `.env` → sync apagada).
- Antes de que el usuario arranque el backend real con las migraciones nuevas: `cp backend/app.db backend/backups/pre-pos-cinco-modulos-<fecha>.db`.

---

### Task 0: Base de tests aislada y helper de migraciones

**Files:**
- Modify: `backend/db.ts:4`
- Modify: `backend/sync/migrations.ts` (helper + versiones)
- Create: `backend/tests/helpers/memory-db.ts`

**Interfaces:**
- Produces: `FALCO_DB_PATH` env, `loadMemoryDb(): Promise<Database>` (importa `../../db.ts` con la ruta `:memory:`), `runTriggerRefreshMigration(db, version: number, name: string): void` exportada desde `sync/migrations.ts`.

- [ ] Step 1: en `db.ts`, `new Database(process.env.FALCO_DB_PATH || "app.db")`.
- [ ] Step 2: en `migrations.ts`, exportar
```ts
export function runTriggerRefreshMigration(db: Db, version: number, name: string): void {
  if (db.prepare("SELECT 1 FROM schema_migrations WHERE version=?").get(version)) return;
  db.transaction(() => {
    refreshSyncTriggers(db);
    db.prepare("INSERT INTO schema_migrations(version,name) VALUES(?,?)").run(version, name);
  })();
}
```
- [ ] Step 3: helper de tests:
```ts
process.env.FALCO_DB_PATH = ":memory:";
export async function loadMemoryDb() {
  const mod = await import("../../db.ts");
  return mod.default;
}
```
- [ ] Step 4: `npm test` → los tests existentes pasan. Commit `test: base en memoria para tests de modelos`.

### Task 1: Calibración apagada

**Files:** `src/routes/index.tsx`, `src/routes/paths.ts`, `src/components/app-sidebar.tsx`, `src/components/command-palette.tsx`.

- [ ] Sacar el lazy import y la ruta `calibration`, el enum `RoutePaths.calibration`, el `RouteKey` `"calibration"`, el ítem del sidebar y la entrada de la paleta (con sus imports de íconos si quedan sin uso).
- [ ] `rg -n "RoutePaths.calibration|CalibrationPage"` en `src` → nada. Commit `feat(calibracion): ocultar el módulo de la navegación`.

### Task 2: Clientes (backend)

**Files:** `backend/db.ts` (columna), `backend/sync/migrations.ts` (v7), `backend/models/CustomerModel.ts`, `backend/controllers/CustomerController.ts`, `backend/routers/CustomerRouter.ts`, Test: `backend/tests/customer-account.test.ts`.

**Interfaces:**
- Produces: `CustomerModel.registerAdjustment({ customer_id, amount, reason, date? })` → `{ adjustmentId, detail }`; `POST /api/customers/:id/adjustments`; `getDetail(...)` con `period.adjustments` y `totals.total_adjustments`; las filas de `payments` incluyen `adjustment_amount`.

- [ ] Step 1 (tests, en rojo): con `loadMemoryDb`, armar un cliente y dos comandas `debt` (30 + 23 = 53, cargadas por SQL directo). Casos:
  1. `registerPayment` de 50 sin descuento → `getDetail(...).balance === 3`, y las comandas siguen en `debt`.
  2. Después, `registerPayment` de 3 → balance 0 y las comandas pasan a `paid`.
  3. Pago de 40 con `discount_amount` 13 → balance 0.
  4. `registerAdjustment` de +500 "Consumo sin comanda" → balance 553; uno de −53 "Bonificación" → balance 0, con las comandas en `paid`.
  5. Validaciones: un ajuste con `amount` 0 o sin motivo lanza error.
  6. `list()` devuelve el mismo balance que `getDetail`.
- [ ] Step 2: columna en `db.ts`, después de crear `customer_account_payments`: `ALTER TABLE customer_account_payments ADD COLUMN adjustment_amount REAL NOT NULL DEFAULT 0` si falta. En `migrations.ts`, `runTriggerRefreshMigration(db, 7, "customer_account_adjustments")` al final de `initializeSyncDatabase`.
- [ ] Step 3: en `CustomerModel`, una sola función `getTotals(id)` que devuelva `total_charged, total_paid, total_discount, total_adjustments, balance` (`balance = charged + adjustments − paid − discount`), usada por `getDetail` y `registerPayment`. En `list()`, sumar `SUM(adjustment_amount)` en el subquery de pagos y en `balance`. `period.adjustments` sale de las filas del período.
- [ ] Step 4: `registerAdjustment`: valida que el cliente esté activo, que `amount` sea finito y distinto de 0, y que `reason.trim()` no esté vacío. Inserta `amount_paid = 0`, `discount_amount = 0`, `payment_method_id = NULL`, `adjustment_amount = amount` y `notes = reason`. Si el saldo queda ≤ 0,01, marca las comandas `debt` como `paid` (lógica compartida con `registerPayment` en un helper `settleIfPaid(customerId)`).
- [ ] Step 5: controller y ruta. Tests en verde. Commit `feat(clientes): ajustes manuales de saldo y saldo con ajustes`.

### Task 3: Clientes (front)

**Files:** `src/modules/customers/index.tsx` (y un componente nuevo `src/modules/customers/account-adjustment-dialog.tsx`).

- [ ] El diálogo "Cobrar cuenta" deja de derivar el descuento de `saldo − total`. Estado propio:
  - `amountToPay` (input numérico, por defecto = saldo − descuento elegido);
  - descuento: botones de % existentes, aplicados sobre el saldo, con 0 por defecto;
  - medio de pago: el mismo selector.
  - Se envía `amount_paid = amountToPay`, `discount_amount = round(saldo × %/100)` y `discount_percentage`.
  - Una línea en vivo: "Queda debiendo $X" (o "Saldo a favor $X" si es negativo).
  - Validación: `amountToPay > 0` o un descuento mayor a 0.
  - Para reutilizar el selector de medio de pago sin el descuento automático de `PaymentSection`: si `PaymentSection` no permite separar las dos cosas, armar el selector en el diálogo con los mismos `payment_methods` (`GET /api/payment-methods` o la fuente que use `PaymentSection`).
- [ ] Botón "Ajustar saldo" que abre `AccountAdjustmentDialog`: toggle Cargo (+) / Abono (−), monto mayor a 0, motivo obligatorio y POST a `/customers/:id/adjustments`. Después se refrescan la lista y el detalle.
- [ ] En la lista de movimientos, las filas con `adjustment_amount ≠ 0` muestran "Ajuste · motivo" y el monto con signo (cargo en ámbar, abono en verde). El resumen del período suma la línea "Ajustes".
- [ ] Commit `fix(clientes): pago parcial deja saldo pendiente en vez de descuento`.

### Task 4: Stock: borrado lógico

**Files:** `backend/db.ts`, `backend/sync/migrations.ts` (v8), `backend/models/StockModel.ts`, `backend/controllers/StockController.ts`, `backend/routers/StockRouter.ts`, `backend/sync/admin-requests.ts`, `src/modules/stock/components/stock-products-tab.tsx`. Test: `backend/tests/stock-soft-delete.test.ts`.

**Interfaces:** `StockModel.softDelete(id): boolean`; `StockModel.create(data)` restaura un producto borrado con el mismo nombre; `DELETE /api/stock/products/:id`.

- [ ] Tests (en rojo):
  1. Con un producto mapeado a un menu item, `softDelete` → desaparece de `getAll`, `getActive` y `getLowStockAlerts`; el mapping se borra; los movimientos previos siguen en `getAllMovements`.
  2. `deductStockForOrder` con una comanda que tiene ese ítem → no cambia el stock del borrado.
  3. `create` con el mismo nombre → mismo id, `deleted_at` nulo, `active = 1`, stock y umbral nuevos.
  4. `softDelete` de un id inexistente → false.
- [ ] Columna `deleted_at TEXT` y `runTriggerRefreshMigration(db, 8, "stock_products_soft_delete")`.
- [ ] Agregar `deleted_at IS NULL` a `getAll`, `getActive`, alertas y al JOIN de `deductStockForOrder`. `getById` lo mantiene para la validación interna.
- [ ] En `create`, buscar por nombre con `deleted_at IS NOT NULL` → UPDATE de restauración, o INSERT si no existe.
- [ ] En `admin-requests.ts`: `SELECT id,current_stock,deleted_at` y, si `deleted_at` tiene valor, lanzar `Producto de stock eliminado: <nombre>`.
- [ ] Front: botón con ícono de tacho en la tarjeta, un `AlertDialog` con el texto de la spec, `fetch DELETE` y refresco. Commit `feat(stock): borrar productos sin perder historial`.

### Task 5: Finanzas: proveedores en gastos y resumen

**Files:** `backend/db.ts`, `backend/sync/migrations.ts` (v9), `backend/models/ReportModel.ts`, `backend/controllers/ReportController.ts`, `backend/routers/ReportRouter.ts`, Create: `backend/services/ExpenseSummaryService.ts`, Test: `backend/tests/expense-summary.test.ts`; front `src/modules/finance/**`.

**Interfaces:**
- `buildExpenseSummary(current: ExpenseRow[], previous: ExpenseRow[])` con `ExpenseRow = { amount: number; category: string; supplier_id: number | null; supplier_name: string | null }` → `{ total, previousTotal, byCategory: {category,total,count,share,previousTotal}[], bySupplier: {supplier_id,supplier_name,total,count}[] }`, ordenados por total desc. Los gastos sin proveedor quedan como `supplier_id: null`, `supplier_name: "Sin proveedor"`.
- `ReportModel.addExpense({..., supplier_id?})`, `getExpensesList` con `supplier_name`, `getExpenseRowsForMonth(month, year)`.
- `GET /api/report/expenses/summary?month&year`.

- [ ] Tests (en rojo) del servicio puro: shares que suman 1, `previousTotal` por categoría (0 si no existía), agrupación "Sin proveedor" y orden. Test con DB: `addExpense` con un `supplier_id` inactivo o inexistente lanza error; con uno válido, la lista trae `supplier_name`.
- [ ] Columna `supplier_id INTEGER REFERENCES suppliers(id)`, índice y `runTriggerRefreshMigration(db, 9, "report_expenses_supplier")`. **Ojo:** la migración de categorías de `db.ts` recrea la tabla solo si falta `'cuotas'` (no aplica en bases ya migradas). El ADD COLUMN va después de ese bloque.
- [ ] Front:
  - `add-expense-modal.tsx` suma un combo de proveedor (`Popover` + `Command` de shadcn si están en `src/components/ui`; si no, un `Input` con lista filtrada) que carga `/cost-engine/suppliers`, más la opción "+ Crear «texto»" (POST y selección).
  - `expenses-tab-content.tsx`: barras por categoría (ancho = share, monto, %, variación contra el mes anterior), bloque "A quién le pagué" y el proveedor en cada fila de la lista.
  - `finance/index.tsx` suma la pestaña "Proveedores" con `SuppliersTab` del motor de costos.
- [ ] Commit `feat(finanzas): proveedor en gastos y resumen mensual por categoría`.

### Task 6: Motor de costos: rentabilidad

**Files:** Create: `backend/services/ProfitabilityService.ts`, `backend/models/ProfitabilityModel.ts`, `backend/controllers/ProfitabilityController.ts`; Modify: `backend/routers/CostEngineRouter.ts`; Test: `backend/tests/profitability.test.ts`; front: Create `src/modules/cost-engine/components/profitability-tab.tsx` (+ `profitability-detail.tsx`); Modify `src/modules/cost-engine/index.tsx`, `types.ts`.

**Interfaces (servicio puro):**
```ts
type Unit = "kg" | "gr" | "l" | "ml" | "unidad";
interface PMenuItem { id: number; name: string; category: string | null; price: number; recipe_id: number | null }
interface PIngredient { recipe_id: number; raw_material_id: number; name: string; quantity: number; unit: Unit; unit_cost: number; purchase_unit: Unit }
interface PRecipe { id: number; name: string }
interface ProfitabilityInput { items: PMenuItem[]; recipes: PRecipe[]; ingredients: PIngredient[]; fixedCostPerItem: number; unitsSold: Record<number, number>; target: number }
interface ProfitabilityRow { menu_item_id; name; category; price; recipe_id; recipe_name; ingredients: {name; quantity; unit; cost; share}[]; recipe_cost; fixed_cost; total_cost; profit; margin: number | null; units_sold; profit_total; target_price: number | null; status: "no_recipe" | "no_price" | "below_target" | "ok" }
interface ProfitabilitySummary { weighted_margin: number | null; profit_total: number; below_target: number; no_recipe: number; items: number }
export function ingredientCost(i: PIngredient): number   // cantidad convertida a la unidad de compra × unit_cost
export function buildProfitability(input): { rows: ProfitabilityRow[]; summary: ProfitabilitySummary }
```
Reglas: `margin = (price − total_cost)/price` (null si price ≤ 0); `target_price = ceil(total_cost/(1−target)/100)*100`; status: sin receta → `no_recipe`; precio ≤ 0 → `no_price`; margin < target → `below_target`; si no, `ok`. `profit_total = profit × units_sold`. `weighted_margin = Σprofit_total / Σ(price × units)` sobre ítems con receta y ventas (null si no hay ventas). Las filas se ordenan por margen ascendente, con `no_recipe` al final.

- [ ] Tests (en rojo): `ingredientCost` con 200 gr de una materia comprada en kg a $10.000/kg → 2000; 50 ml de una comprada en l; unidad. Fila de ejemplo: costo 1500 + fijo 100, precio 5000 → profit 3400, margen 0,68, ok con objetivo 0,65; precio 4000 → `below_target` y `target_price` 4600. Ítem sin receta y precio 0. `weighted_margin` con dos ítems y ventas distintas.
- [ ] Modelo: menú activo con categoría (`menu_items JOIN menu_category`), recetas, ingredientes con `raw_materials` (unit_cost y purchase_unit), `fixedCostPerItem = SUM(cost_per_item)` de `fixed_costs` con `active=1 AND is_global=1`, y unidades vendidas: `SUM(oi.quantity)` agrupado por `menu_item_id` de órdenes con `status IN ('paid','debt')` y `strftime('%Y-%m', o.created_at)` del mes.
- [ ] Controller y ruta `GET /cost-engine/profitability?month&year&target`. `target` se valida en (0, 1) y por defecto es 0,65.
- [ ] Front: pestaña "Rentabilidad" por defecto. Se saca la pestaña "Productos". KPIs, objetivo en `localStorage` (`falco.costEngine.targetMargin`), tabla ordenable, filtros, panel de detalle con simulador. El tooltip explica la diferencia entre margen y markup. Commit `feat(costos): rentabilidad de la carta con margen y ventas del mes`.

### Task 7: Verificación

- [ ] `cd backend && npm test`: todo en verde.
- [ ] Copiar `app.db` al scratchpad y levantar `npx tsx <repo>/backend/server.ts` con `FALCO_DB_PATH=<copia>` y cwd en el scratchpad. Probar con curl cada endpoint nuevo (ajuste, pago parcial, DELETE de stock, gasto con proveedor, summary y profitability) y confirmar que las migraciones 7, 8 y 9 quedaron en `schema_migrations`.
- [ ] Revisar la UI con el Vite del front apuntando a ese backend (puerto 3001) cuando sea posible.
