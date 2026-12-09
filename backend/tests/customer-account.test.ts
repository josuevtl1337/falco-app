import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { loadMemoryDb } from "./helpers/memory-db.ts";

const db = await loadMemoryDb();
const { CustomerModel } = await import("../models/CustomerModel.ts");

let customerId: number;
let cashId: number;

function seedCustomerWithDebt(): void {
  db.exec("DELETE FROM customer_account_payments; DELETE FROM orders; DELETE FROM customers;");
  const customer = CustomerModel.create({ name: `Cliente ${Date.now()}-${Math.random()}` }) as {
    id: number;
  };
  customerId = customer.id;
  cashId = Number(
    (
      db.prepare("INSERT OR IGNORE INTO payment_methods (name, code) VALUES ('Efectivo test', 'cash_test')").run(),
      db.prepare("SELECT id FROM payment_methods WHERE code = 'cash_test'").get() as { id: number }
    ).id,
  );
  const insertOrder = db.prepare(
    "INSERT INTO orders (shift, status, total_amount, customer_id) VALUES ('morning', 'debt', ?, ?)",
  );
  insertOrder.run(30, customerId);
  insertOrder.run(23, customerId);
}

function orderStatuses(): string[] {
  return (
    db.prepare("SELECT status FROM orders WHERE customer_id = ? ORDER BY id").all(customerId) as Array<{
      status: string;
    }>
  ).map((row) => row.status);
}

function pay(amount: number, discount = 0) {
  return CustomerModel.registerPayment({
    customer_id: customerId,
    payment_method_id: cashId,
    amount_paid: amount,
    discount_amount: discount,
  });
}

describe("cuenta corriente de clientes", () => {
  beforeEach(seedCustomerWithDebt);

  it("un pago parcial deja el saldo pendiente y no lo convierte en descuento", () => {
    const { detail } = pay(50);
    assert.equal(detail.balance, 3);
    assert.deepEqual(orderStatuses(), ["debt", "debt"]);
  });

  it("al completar el pago las comandas pasan a pagadas", () => {
    pay(50);
    const { detail } = pay(3);
    assert.equal(detail.balance, 0);
    assert.deepEqual(orderStatuses(), ["paid", "paid"]);
  });

  it("el descuento explícito también salda la cuenta", () => {
    const { detail } = pay(40, 13);
    assert.equal(detail.balance, 0);
    assert.deepEqual(orderStatuses(), ["paid", "paid"]);
  });

  it("un cargo manual sube el saldo y un abono lo baja", () => {
    let result = CustomerModel.registerAdjustment({
      customer_id: customerId,
      amount: 500,
      reason: "Consumo sin comanda",
    });
    assert.equal(result.detail.balance, 553);
    assert.equal(result.detail.totals.total_adjustments, 500);

    result = CustomerModel.registerAdjustment({
      customer_id: customerId,
      amount: -553,
      reason: "Bonificación",
    });
    assert.equal(result.detail.balance, 0);
    assert.deepEqual(orderStatuses(), ["paid", "paid"]);
  });

  it("el ajuste no cuenta como cobro", () => {
    CustomerModel.registerAdjustment({ customer_id: customerId, amount: -10, reason: "Redondeo" });
    const row = db
      .prepare("SELECT amount_paid, discount_amount, payment_method_id, adjustment_amount, notes FROM customer_account_payments")
      .get() as Record<string, unknown>;
    assert.deepEqual(row, {
      amount_paid: 0,
      discount_amount: 0,
      payment_method_id: null,
      adjustment_amount: -10,
      notes: "Redondeo",
    });
  });

  it("rechaza ajustes en cero, sin motivo o de clientes inexistentes", () => {
    assert.throws(() => CustomerModel.registerAdjustment({ customer_id: customerId, amount: 0, reason: "x" }));
    assert.throws(() => CustomerModel.registerAdjustment({ customer_id: customerId, amount: 10, reason: "  " }));
    assert.throws(() => CustomerModel.registerAdjustment({ customer_id: 999999, amount: 10, reason: "x" }));
  });

  it("la lista y el detalle calculan el mismo saldo", () => {
    pay(20);
    CustomerModel.registerAdjustment({ customer_id: customerId, amount: 7, reason: "Café para llevar" });
    const fromList = (CustomerModel.list() as Array<{ id: number; balance: number }>).find(
      (customer) => customer.id === customerId,
    );
    assert.equal(fromList?.balance, 40);
    assert.equal(CustomerModel.getDetail(customerId).balance, 40);
  });

  it("una comanda cargada a una cuenta con saldo a favor queda cobrada", () => {
    pay(53);
    CustomerModel.registerAdjustment({ customer_id: customerId, amount: -13000, reason: "Deuda personal" });
    const orderId = Number(
      db.prepare("INSERT INTO orders (shift, status, total_amount) VALUES ('morning', 'open', 800)").run()
        .lastInsertRowid,
    );
    CustomerModel.assignOrder(orderId, customerId);
    const order = db.prepare("SELECT status FROM orders WHERE id = ?").get(orderId) as { status: string };
    assert.equal(order.status, "paid");
    assert.equal(CustomerModel.getDetail(customerId).balance, -12200);
  });

  it("si el saldo a favor no alcanza, la comanda queda pendiente", () => {
    pay(53);
    CustomerModel.registerAdjustment({ customer_id: customerId, amount: -500, reason: "Deuda personal" });
    const orderId = Number(
      db.prepare("INSERT INTO orders (shift, status, total_amount) VALUES ('morning', 'open', 800)").run()
        .lastInsertRowid,
    );
    CustomerModel.assignOrder(orderId, customerId);
    const order = db.prepare("SELECT status FROM orders WHERE id = ?").get(orderId) as { status: string };
    assert.equal(order.status, "debt");
    assert.equal(CustomerModel.getDetail(customerId).balance, 300);
  });

  it("poner en cero con un ajuste salda la deuda sin contar como cobro", () => {
    const { balance } = CustomerModel.getDetail(customerId);
    CustomerModel.registerAdjustment({ customer_id: customerId, amount: -balance, reason: "Cuenta puesta en cero" });
    const detail = CustomerModel.getDetail(customerId);
    assert.equal(detail.balance, 0);
    assert.equal(detail.totals.total_paid, 0);
    assert.deepEqual(orderStatuses(), ["paid", "paid"]);
  });

  it("poner en cero un saldo a favor lo deja en cero", () => {
    pay(53);
    CustomerModel.registerAdjustment({ customer_id: customerId, amount: -500, reason: "Deuda personal" });
    CustomerModel.registerAdjustment({ customer_id: customerId, amount: 500, reason: "Cuenta puesta en cero" });
    assert.equal(CustomerModel.getDetail(customerId).balance, 0);
  });

  it("un cobro con fecha pasada cae en el mes de esa fecha", () => {
    CustomerModel.registerPayment({
      customer_id: customerId,
      payment_method_id: cashId,
      amount_paid: 53,
      payment_date: "2026-11-15",
    });
    assert.equal(CustomerModel.getDetail(customerId, 11, 2026).period.paid, 53);
    assert.equal(CustomerModel.getDetail(customerId, 12, 2026).period.paid, 0);
  });

  it("rechaza cobros con fecha inválida o futura", () => {
    const withDate = (payment_date: string) => () =>
      CustomerModel.registerPayment({ customer_id: customerId, payment_method_id: cashId, amount_paid: 10, payment_date });
    assert.throws(withDate("15/11/2026"), /Fecha inválida/);
    assert.throws(withDate("2999-01-01"), /futura/);
  });
});
