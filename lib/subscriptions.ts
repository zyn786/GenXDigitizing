/**
 * Changing plans. A customer's running plan stays until the new one is paid
 * for, so for a while they have two: the running one and the one waiting.
 */

/** A plan that is in use, even if the customer has asked to end it. */
export const RUNNING = ["active", "cancellation_requested"];

/** The plan in use and the one waiting for payment. `subs` is newest first. */
export function splitPlans<T extends { status: string }>(subs: T[]) {
  return {
    running: subs.find((s) => RUNNING.includes(s.status)) ?? null,
    waiting: subs.find((s) => s.status === "pending") ?? null,
  };
}

/** The plan a first invoice is for. Renewals and order invoices give null. */
export function requestedPlan(notes: string | null | undefined): string | null {
  return /^Subscription:\s*(\w+) plan/i.exec(notes ?? "")?.[1]?.toLowerCase() ?? null;
}

/** A plan has started: every other one of this customer ends now. */
export async function endOtherPlans(db: any, clientId: string, keepId: string) {
  const { error } = await db
    .from("client_subscriptions")
    .update({
      status: "cancelled",
      cancellation_reason: "plan_change",
      updated_at: new Date().toISOString(),
    })
    .eq("client_id", clientId)
    .neq("id", keepId)
    .in("status", [...RUNNING, "paused"]);
  if (error) throw new Error(error.message);
}

/** A newer request replaces older ones that were never paid, with their invoices. */
export async function dropOlderRequests(
  db: any,
  clientId: string,
  keepId: string,
  invoiceIds: string[]
) {
  const now = new Date().toISOString();
  const { error } = await db
    .from("client_subscriptions")
    .update({ status: "cancelled", cancellation_reason: "request_replaced", updated_at: now })
    .eq("client_id", clientId)
    .neq("id", keepId)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
  if (!invoiceIds.length) return;
  // Only while still unpaid: a payment may have arrived a moment ago.
  const { error: invErr } = await db
    .from("invoices")
    .update({ status: "cancelled", updated_at: now })
    .in("id", invoiceIds)
    .eq("status", "pending");
  if (invErr) throw new Error(invErr.message);
}
