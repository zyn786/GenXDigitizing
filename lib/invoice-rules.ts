/**
 * Status and dates for a new order invoice.
 *
 * An order paid with plan credits (or brought to $0 by a discount) has
 * nothing left to pay. Its invoice is created already settled: output
 * downloads require a *paid* invoice row (006_payment_gating_rls.sql), so a
 * "$0 pending" invoice locked the customer out of files they had paid for.
 */
export function needsPayment(price: unknown): boolean {
  const n = Number(price);
  return Number.isFinite(n) && n > 0;
}

export function initialInvoiceFields(price: unknown, now: number = Date.now()) {
  const n = Number(price);
  const amount = Number.isFinite(n) && n > 0 ? n : 0;
  if (!needsPayment(price)) {
    return {
      amount,
      status: "paid" as const,
      paid_at: new Date(now).toISOString(),
      notes: "Nothing to pay: covered by plan credits or a discount",
    };
  }
  return {
    amount,
    status: "pending" as const,
    due_at: new Date(now + 86_400_000).toISOString(),
  };
}
