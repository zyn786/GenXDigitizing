// @ts-nocheck
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Plan renewal, once a day (.github/workflows/schedule.yml). Pay first:
 *
 *   3 days before the month ends: invoice for the next month
 *   4 to 6 days after it was due:  a reminder a day
 *   7 days after it was due:       plan paused
 *   30 days after it was due:      plan ended
 *
 * The new designs are added when the invoice is paid (lib/payments/settle.ts).
 * Safe to run twice: each step first looks at what is already there.
 */

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { PLAN_CONFIG } from "@/lib/plans";
import { loadPlanPrices } from "@/lib/plan-prices";
import { emailPlanPaused, emailPlanRenewing, emailPlanUnpaid } from "@/lib/email/subscription";
import {
  billDue,
  billsFrom,
  daysToPause,
  dropRenewalBills,
  renewalPlan,
  renewalStep,
} from "@/lib/plan-renewal";
import { notifyUser, notifyRole } from "@/lib/notify-helpers";
import { createCronMonitor } from "@/lib/cron-monitor";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { formatDate } from "@/lib/utils";

export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const monitor = createCronMonitor("subscription-renewal");
  try {
    const db = createAdminClient();
    const now = Date.now();
    const prices = await loadPlanPrices(db);
    const { data: subs, error } = await db
      .from("client_subscriptions")
      .select("*, clients:client_id(user_id, company_name, users(email))")
      .in("status", ["active", "paused"])
      .not("current_period_end", "is", null)
      .order("current_period_end", { ascending: true });
    if (error) throw new Error(error.message);

    const done = { bill: 0, remind: 0, pause: 0, end: 0 };
    const billed: string[] = [];
    const failed: string[] = [];

    // One at a time, and one plan that fails must not stop the others.
    for (const sub of subs ?? []) {
      try {
        const step = await renew(sub);
        if (step) done[step]++;
      } catch (e) {
        console.error("[renewal]", sub.id, e);
        failed.push(sub.id);
      }
    }

    async function renew(sub) {
      const plan = PLAN_CONFIG[sub.plan];
      if (!plan) return null;
      const { data: bills, error: billErr } = await db
        .from("invoices")
        .select("id, status, due_at, notes, created_at, amount")
        .eq("client_id", sub.client_id)
        .gte("created_at", new Date(billsFrom(sub)).toISOString())
        .ilike("notes", "Subscription renewal:%")
        .order("created_at", { ascending: false });
      if (billErr) throw new Error(billErr.message);
      const bill = bills.find((b) => renewalPlan(b.notes) === sub.plan) ?? null;
      const step = renewalStep(sub, bill, now);
      if (!step) return null;

      const email = sub.clients?.users?.email;
      const left = Math.max(
        0,
        sub.designs_total - (sub.designs_used || 0) + (sub.designs_rolled_over || 0)
      );
      const setStatus = async (status) => {
        const { error: updErr } = await db
          .from("client_subscriptions")
          .update({ status, updated_at: new Date(now).toISOString() })
          .eq("id", sub.id)
          .eq("status", sub.status)
          // Paid a moment ago: the month has moved on, so leave it running.
          .eq("current_period_end", sub.current_period_end);
        if (updErr) throw new Error(updErr.message);
      };
      // A message that fails must not repeat or undo the step itself.
      const tell = async (title, body, mail, action_url = "/client/invoices") => {
        const results = await Promise.allSettled([
          sub.clients?.user_id &&
            notifyUser(sub.clients.user_id, { type: "system", title, body, action_url }),
          email && mail?.(),
        ]);
        for (const r of results) {
          if (r.status === "rejected") console.error("[renewal] message", sub.id, r.reason);
        }
      };

      if (step === "bill") {
        const price = prices[sub.plan];
        const due = billDue(sub, now);
        const { error: insErr } = await db.from("invoices").insert({
          client_id: sub.client_id,
          amount: price,
          currency: "USD",
          status: "pending",
          due_at: new Date(due).toISOString(),
          notes: `Subscription renewal: ${sub.plan} plan (${plan.designs} designs/mo) — $${price}/month`,
        });
        if (insErr) throw new Error(insErr.message);
        const day = formatDate(new Date(due).toISOString());
        billed.push(
          `${sub.clients?.company_name || email || "Customer"}: ${plan.label}, $${price}`
        );
        await tell(
          `Your next month: ${plan.label} plan`,
          `Pay $${price} by ${day} to get your next ${plan.designs} designs.`,
          () => emailPlanRenewing(email, plan.label, price, plan.designs, day, left)
        );
      }
      if (step === "remind") {
        const days = daysToPause(bill, now);
        const when = `${days} ${days === 1 ? "day" : "days"}`;
        await tell(
          `Your ${plan.label} plan pauses in ${when}`,
          "The invoice for your next month is not paid yet.",
          () => emailPlanUnpaid(email, plan.label, Number(bill.amount), when)
        );
      }
      if (step === "pause") {
        await setStatus("paused");
        await tell(
          `Your ${plan.label} plan is paused`,
          "The invoice for your next month is not paid. Pay it to start the plan again.",
          () => emailPlanPaused(email, plan.label, Number(bill.amount))
        );
      }
      if (step === "end") {
        await setStatus("expired");
        await dropRenewalBills(db, sub.client_id);
        await tell(
          `Your ${plan.label} plan has ended`,
          "It was paused for a while. You can start a plan again at any time.",
          null,
          "/client/subscribe"
        );
      }
      return step;
    }

    if (billed.length) {
      await notifyRole("admin", {
        type: "system",
        title: `${billed.length} plan ${billed.length === 1 ? "renewal" : "renewals"} invoiced`,
        body: billed.join("\n"),
        action_url: "/admin/subscriptions",
      }).catch((e) => console.error("[renewal] admin notice:", e));
    }
    if (failed.length) throw new Error(`${failed.length} plans could not be renewed`);
    return monitor.success(done);
  } catch (err) {
    return monitor.error(err);
  }
}
