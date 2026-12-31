/**
 * Plan renewal: pay first. The invoice for the next month goes out shortly
 * before this one ends, the new designs are added when it is paid, and a plan
 * that stays unpaid is paused, then ended.
 */
import { reportedPayment } from "@/lib/payments/method";

/** Days before the end of the month that the next invoice goes out. */
export const BILL_DAYS = 3;
/** Days after the due date that a plan keeps running, and that it can be paid late. */
export const PAUSE_DAYS = 7;
export const END_DAYS = 30;
const REMIND_DAYS = 4;
export const DAY = 86_400_000;

export interface Bill {
  status: string;
  due_at: string | null;
  notes: string | null;
  created_at: string;
}
interface Plan {
  status: string;
  current_period_end: string | null;
}

/** The plan a renewal invoice is for. */
export function renewalPlan(notes: string | null | undefined): string | null {
  return /^Subscription renewal:\s*(\w+) plan/i.exec(notes ?? "")?.[1]?.toLowerCase() ?? null;
}

const time = (at: string | null) => new Date(at ?? 0).getTime();

/** From when the next month can be billed. An older renewal invoice is for an earlier month. */
export const billsFrom = (sub: Plan) => time(sub.current_period_end) - BILL_DAYS * DAY;

/** Due when the month ends, or today when it ended without an invoice. */
export const billDue = (sub: Plan, now: number) => Math.max(time(sub.current_period_end), now);

export type RenewalStep = "bill" | "remind" | "pause" | "end" | null;

/** What a plan needs today. `bill` is its newest invoice since `billsFrom`. */
export function renewalStep(sub: Plan, bill: Bill | null, now: number): RenewalStep {
  // Paid, or the customer says so and we still have to look: leave it alone.
  if (bill && (bill.status === "paid" || reportedPayment(bill.notes) !== null)) return null;
  const late = (now - time(bill?.due_at ?? sub.current_period_end)) / DAY;
  if (sub.status === "paused") return late >= END_DAYS ? "end" : null;
  if (sub.status !== "active" || now < billsFrom(sub)) return null;
  if (!bill) return "bill";
  if (late >= PAUSE_DAYS) return "pause";
  return late >= REMIND_DAYS ? "remind" : null;
}

/** Whole days until an unpaid plan is paused. */
export const daysToPause = (bill: Bill, now: number) =>
  Math.max(1, Math.ceil(PAUSE_DAYS - (now - time(bill.due_at)) / DAY));

/**
 * The next month is paid for: add its designs. Up to half a month of unused
 * designs carries over. Paying early or late never costs the customer days.
 */
export async function startNextMonth(db: any, clientId: string, plan: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: rows, error: readErr } = await db
      .from("client_subscriptions")
      .select("id, designs_total, designs_used, designs_rolled_over, current_period_end")
      .eq("client_id", clientId)
      .eq("plan", plan)
      .in("status", ["active", "paused", "cancellation_requested"])
      .order("created_at", { ascending: false })
      .limit(1);
    if (readErr) throw new Error(readErr.message);
    const sub = rows?.[0];
    if (!sub) throw new Error("no running plan to renew");
    const unused = sub.designs_total + (sub.designs_rolled_over || 0) - (sub.designs_used || 0);
    const now = Date.now();
    const { data: saved, error } = await db
      .from("client_subscriptions")
      .update({
        status: "active",
        cancellation_reason: null,
        cancellation_notes: null,
        designs_used: 0,
        designs_rolled_over: Math.max(0, Math.min(unused, Math.floor(sub.designs_total / 2))),
        current_period_start: new Date(now).toISOString(),
        current_period_end: new Date(billDue(sub, now) + 30 * DAY).toISOString(),
        updated_at: new Date(now).toISOString(),
      })
      .eq("id", sub.id)
      // An order may use a design at this very moment. Then read again.
      .eq("designs_used", sub.designs_used)
      .select("id");
    if (error) throw new Error(error.message);
    if (saved?.length) return;
  }
  throw new Error("the plan kept changing");
}

/** The plan ended, so its unpaid next month is not owed. A reported payment stays to be checked. */
export async function dropRenewalBills(db: any, clientId: string) {
  const { data, error } = await db
    .from("invoices")
    .select("id, notes")
    .eq("client_id", clientId)
    .eq("status", "pending")
    .ilike("notes", "Subscription renewal:%");
  if (error) throw new Error(error.message);
  const ids = (data ?? [])
    .filter((i: any) => reportedPayment(i.notes) === null)
    .map((i: any) => i.id);
  if (!ids.length) return;
  const { error: updErr } = await db
    .from("invoices")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .in("id", ids)
    .eq("status", "pending");
  if (updErr) throw new Error(updErr.message);
}
