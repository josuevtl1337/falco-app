# POS Falco: cinco cambios de módulos (diseño)

Fecha: 2026-12-04 · Rama: `feat/pos-cinco-modulos`

Se implementa en este orden, un commit (o más) por módulo: calibración → clientes → stock → finanzas → motor de costos.

## Restricciones transversales

- `backend/app.db` tiene datos reales. Antes de correr cualquier migración nueva contra ella se copia a `backend/backups/`. Las pruebas manuales se hacen contra una copia, con el backend arrancado desde una carpeta temporal (así `dotenv` no carga `.env` y la sync queda apagada).
- **Sync con la nube.** Las tablas replicadas (`backend/sync/entities.ts`) tienen triggers que serializan las columnas que existían cuando se instalaron. Toda columna nueva en una tabla replicada necesita una versión nueva en `backend/sync/migrations.ts` que llame a `refreshSyncTriggers`. La nube acepta solo una lista fija de entidades (`allowed_entities` en `supabase/migrations/202607060002_harden_sync_batch.sql`): **no se crean tablas replicadas nuevas**. Las columnas extra en el payload no rompen nada porque la nube guarda `payload` como `jsonb`.
- Las columnas nuevas se agregan en `backend/db.ts` con el patrón existente (`PRAGMA table_info` + `ALTER TABLE ... ADD COLUMN`).
- La lógica nueva lleva tests en `backend/tests` (`node --test`, base `:memory:`). Para que la lógica se pueda testear sin el singleton de `db.ts`, las funciones nuevas son puras o reciben la `db` como parámetro.

## 1. Calibración: apagar

- Se saca la ruta `calibration` de `src/routes/index.tsx` y `src/routes/paths.ts`, el ítem del sidebar (`src/components/app-sidebar.tsx`) y la entrada de `src/components/command-palette.tsx`.
- Quedan intactos: `src/modules/calibration/`, el router del backend, la tabla `calibrations` y su sync. Volver a prenderlo es revertir el commit.
- Sin migración ni tests (no hay lógica nueva).

## 2. Clientes: pagos parciales y ajustes manuales

**El bug.** `src/modules/customers/index.tsx` calcula `discountAmount = saldo - monto pagado`, así que un pago parcial se registra como descuento y el saldo queda en 0. El backend ya soporta pagos parciales.

**Modelo.** Nueva columna `customer_account_payments.adjustment_amount REAL NOT NULL DEFAULT 0` (migración de sync v7).
- Pago: `amount_paid > 0`, `adjustment_amount = 0`.
- Ajuste: `amount_paid = 0`, `discount_amount = 0`, `payment_method_id = NULL`, `adjustment_amount` con signo: **positivo = cargo** (sube la deuda), **negativo = abono** (la baja). El motivo va en `notes` (obligatorio).
- Así el dashboard de la nube, que suma `amount_paid` como cobros, no se distorsiona.

**Saldo** (una sola función, usada por `list`, `getDetail` y `registerPayment`):
`saldo = Σ comandas (debt|paid) + Σ adjustment_amount − Σ amount_paid − Σ discount_amount`

**Backend**
- `POST /api/customers/:id/adjustments` `{ amount, reason, date? }`. Valida: `amount ≠ 0`, `reason` no vacío, el cliente existe.
- `registerPayment`: sin cambios de contrato. Cuando el saldo queda ≤ 0,01 marca las comandas `debt` como `paid` (como hoy, pero con el saldo que incluye ajustes).
- `getDetail` devuelve los ajustes dentro de `payments` (con `adjustment_amount`) y suma `adjustments` en `period` y `totals`.

**Front**
- Diálogo "Cobrar cuenta": campo **Monto que paga** (por defecto, el saldo), **descuento opcional y explícito** (el % existente de `PaymentSection` aplicado sobre el saldo) y una línea en vivo "Queda debiendo $X". El descuento solo se manda si el usuario lo elige.
- Botón **Ajustar saldo**: un selector Cargo/Abono, el monto y el motivo.
- La lista de movimientos muestra los ajustes con su motivo y su signo.

**Tests:** cálculo del saldo con pagos parciales (53 − 50 = 3), descuento explícito, ajuste cargo/abono, comandas que pasan a `paid` solo cuando el saldo llega a 0, y validaciones.

## 3. Stock: borrado lógico de productos

**Modelo.** `stock_products.deleted_at TEXT NULL` (migración de sync v8).

**Backend**
- `DELETE /api/stock/products/:id`: en una transacción pone `deleted_at = ahora` y `active = 0`, y borra sus filas de `stock_menu_item_map` (deja de descontar). Los movimientos se conservan.
- Todas las lecturas (`getAll`, `getActive`, alertas, descuento por comanda) excluyen `deleted_at IS NOT NULL`. Los movimientos históricos siguen mostrando el nombre.
- `create` con un nombre que ya pertenece a un producto borrado lo **restaura** (limpia `deleted_at`, `active = 1` y aplica el stock y el umbral nuevos) en lugar de fallar por el `UNIQUE`.
- `sync/admin-requests.ts`: un ajuste remoto sobre un producto borrado se rechaza con un mensaje claro.

**Front.** Botón de borrar en la tarjeta del producto, con confirmación ("Se oculta y deja de descontarse. El historial se conserva.").

**Tests:** el borrado oculta el producto y quita sus vínculos, el historial se conserva, recrear restaura y una comanda no descuenta de un producto borrado.

## 4. Finanzas: proveedores en gastos y resumen por categoría

**Modelo.** `report_expenses.supplier_id INTEGER NULL REFERENCES suppliers(id)` (migración de sync v9). Sin backfill: los gastos viejos quedan sin proveedor.

**Backend**
- `POST /api/report/expenses` acepta `supplier_id` opcional (validado: el proveedor existe y está activo).
- La lista de gastos devuelve `supplier_name` (con `LEFT JOIN`).
- `GET /api/report/expenses/summary?month&year`:
  - `byCategory`: `{ category, total, count, share (0–1), previousTotal }` (`previousTotal` es el mes anterior).
  - `bySupplier`: `{ supplier_id, supplier_name, total, count }` ordenado por total (los gastos sin proveedor se agrupan como "Sin proveedor").
  - `total` y `previousTotal`.
- El CRUD de proveedores reutiliza `/api/cost-engine/suppliers`.

**Front**
- Modal de gasto: un **combo con búsqueda** de proveedores (opcional, siempre visible) con la opción "+ Crear proveedor «texto»" en línea.
- Pestaña Gastos: el resumen pasa a barras horizontales por categoría (monto, % del total y variación contra el mes anterior) y suma un bloque "A quién le pagué" (top proveedores del mes).
- Nueva pestaña **Proveedores** en Finanzas, que reutiliza el componente `suppliers-tab` del motor de costos.

**Tests:** función pura de armado del resumen (share, mes anterior y agrupación sin proveedor) y validación del `supplier_id`.

## 5. Motor de costos: "Rentabilidad de la carta"

**Concepto.** La fuente de verdad del precio es `menu_items.price` (lo que realmente cobrás). `cost_products` era una capa paralela con un "precio sugerido" por markup (200 % sobre costo) que no coincide con la carta: se oculta de la UI y no se borra. En la UI se usa **margen sobre precio**: `(precio − costo) / precio`. Con un tooltip se aclara la diferencia con el markup.

**Costo de un ítem** = costo de la receta, recalculado en vivo desde los ingredientes y el costo unitario actual de cada materia prima (no el `recipe_cost` guardado, que puede estar viejo), + gasto fijo por ítem = Σ `cost_per_item` de los `fixed_costs` globales activos. Los gastos "por minuto" no se aplican porque los ítems de carta no tienen tiempo de preparación (queda indicado en la UI).

**Backend**
- `services/ProfitabilityService.ts` (puro): recibe ítems, recetas con ingredientes, materias primas, gastos fijos y ventas, y devuelve filas `{ menu_item_id, name, category, price, recipe_id, recipe_name, ingredients[{name, quantity, unit, cost}], recipe_cost, fixed_cost, total_cost, profit, margin, units_sold, profit_total, status }` más un resumen.
  - `status`: `no_recipe` | `no_price` | `below_target` | `ok`, según el margen objetivo.
  - Resumen: margen promedio ponderado por ventas, ganancia total del mes, cantidad de ítems bajo el objetivo y cantidad de ítems sin receta.
  - `target_price` = `total_cost / (1 − objetivo)`, redondeado hacia arriba a $100: el precio necesario para llegar al objetivo.
- `GET /api/cost-engine/profitability?month&year&target=0.65`. Las unidades vendidas salen de `order_items` de comandas con `status IN ('paid','debt')` del mes. Solo se incluyen ítems de carta activos.

**Front (pestaña nueva por defecto "Rentabilidad")**
- Encabezado con KPIs: margen promedio, ganancia del mes, "N productos bajo el objetivo" y "N sin receta" (las dos últimas sirven de filtro con un clic).
- Margen objetivo editable (por defecto 65 %, guardado en `localStorage`).
- Tabla: producto, costo, precio, ganancia $, margen % con semáforo, vendidos en el mes y ganancia total. Se puede ordenar por cualquier columna, filtrar por categoría y buscar.
- Al hacer clic en una fila se abre un panel lateral con el desglose de ingredientes (costo de cada uno y su % del costo), el gasto fijo, el "precio para llegar al objetivo" y un simulador de precio (no persiste) que muestra el margen resultante.
- Las demás pestañas (Materias primas, Recetas, Gastos fijos, Proveedores y Sync de catálogo) quedan como configuración. La pestaña "Productos" (`cost_products`) se saca.

**Tests:** el servicio puro: conversión de unidades (gr contra kg y ml contra l), margen y ganancia, ítem sin receta o sin precio, estado contra el objetivo, promedio ponderado por ventas y precio objetivo redondeado.

## Fuera de alcance

- Desplegar migraciones a Supabase o tocar el dashboard de la nube.
- Borrar código o datos de calibración y de `cost_products`.
- Vincular gastos históricos con proveedores.
