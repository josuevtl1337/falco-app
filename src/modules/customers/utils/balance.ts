// A customer balance is a ledger: positive means the customer owes the shop,
// negative means the shop owes the customer (credit they can spend).

/** Below this, a balance is treated as zero (avoids "debe $0,01" from float rounding). */
const EPSILON = 0.01;

export type BalanceTone = "debt" | "credit" | "settled";

export interface BalanceView {
  tone: BalanceTone;
  /** UI label: "Debe", "A favor" or "Al día". */
  label: string;
  /** Always positive; the label tells the direction. */
  amount: number;
}

export function describeBalance(balance: number): BalanceView {
  if (balance > EPSILON)
    return { tone: "debt", label: "Debe", amount: balance };
  if (balance < -EPSILON)
    return { tone: "credit", label: "A favor", amount: -balance };
  return { tone: "settled", label: "Al día", amount: 0 };
}

/** What customers owe the shop and what the shop owes them, kept apart so one doesn't hide the other. */
export function splitBalances(balances: number[]): {
  owed: number;
  credit: number;
} {
  return balances.reduce(
    (acc, balance) => {
      if (balance > EPSILON) acc.owed += balance;
      else if (balance < -EPSILON) acc.credit -= balance;
      return acc;
    },
    { owed: 0, credit: 0 },
  );
}

/** Today's date as YYYY-MM-DD in local time. toISOString() is UTC: after 21:00 in Argentina it is already tomorrow. */
export function todayLocal(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
