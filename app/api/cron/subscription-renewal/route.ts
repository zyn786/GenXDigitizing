// @ts-nocheck
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Subscription Renewal Cron — runs daily via Vercel Cron.
 *
 * Lifecycle:
 *   Day -3:     Pre-renewal alert → client reminder + admin summary
 *   Day 0:      Period ends → auto-renew with rollover + new invoice
 *   Day 1-7:    Grace period → reminder notifications
 *   Day 7:      Grace expired → pause subscription
 *   Day 30:     Abandoned → cancel/expire
 *
 * Secure with CRON_SECRET env var.
 */

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { PLAN_CONFIG } from "@/lib/plans";
import { loadPlanPrices } from "@/lib/plan-prices";
import {
  emailSubscriptionExpiring,
  emailSubscriptionRenewed,
  emailSubscriptionRenewing,
} from "@/lib/email/subscription";
import { notifyUser, notifyRole } from "@/lib/notify-helpers";
import { createCronMonitor } from "@/lib/cron-monitor";
import { isAuthorizedCron } from "@/lib/cron-auth";

const GRACE_DAYS = 7;
const ABANDON_DAYS = 30;
const PRE_RENEWAL_DAYS = 3; // Alert 3 days before period ends

export async function GET(req: NextRequest) {
  const monitor = createCronMonitor("subscription-renewal");
  try {
    // Vercel Cron sends `Authorization: Bearer $CRON_SECRET`; this used to read
    // only x-cron-secret and fail open when the secret was unset. See lib/cron-auth.
    if (!isAuthorizedCron(req)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();
    const now = new Date();
    const prices = await loadPlanPrices(supabase);
    const planFor = (plan: string) =>
      PLAN_CONFIG[plan] && { ...PLAN_CONFIG[plan], price: prices[plan] };
    const graceStart = new Date(now.getTime() - GRACE_DAYS * 24 * 3600000);
    const abandonStart = new Date(now.getTime() - ABANDON_DAYS * 24 * 3600000);

    // Pre-renewal tracking
    const preRenewalAlert: string[] = [];
    const renewed: string[] = [];
    const reminded: string[] = [];
    const paused: string[] = [];
    const expired: string[] = [];

    // ── Phase 0: Pre-renewal alerts (3 days before period ends) ──
    const preRenewalStart = new Date(now.getTime() + PRE_RENEWAL_DAYS * 24 * 3600000);
    const preRenewalEnd = new Date(now.getTime() + (PRE_RENEWAL_DAYS + 1) * 24 * 3600000);

    const { data: renewingSoon, error: renewingSoonError } = await supabase
      .from("client_subscriptions")
      .select("*, clients:client_id(user_id, company_name, users(email))")
      .eq("status", "active")
      .gte("current_period_end", preRenewalStart.toISOString())
      .lt("current_period_end", preRenewalEnd.toISOString());
    if (renewingSoonError) throw new Error(renewingSoonError.message);

    const adminAlertLines: string[] = [];

    for (const sub of renewingSoon ?? []) {
      const planCfg = planFor(sub.plan);
      if (!planCfg) continue;

      const clientUser = (sub.clients as any)?.user_id;
      const clientEmail = (sub.clients as any)?.users?.email;
      const company = (sub.clients as any)?.company_name || "Unknown";
      const remaining =
        (sub.designs_total || 0) - (sub.designs_used || 0) + (sub.designs_rolled_over || 0);

      // Notify client
      if (clientUser) {
        await notifyUser(clientUser, {
          type: "system",
          title: `📅 Subscription renews in ${PRE_RENEWAL_DAYS} days — ${sub.plan.toUpperCase()}`,
          body: `Your ${planCfg.label} plan (${planCfg.designs} designs/mo) renews at $${planCfg.price} on ${new Date(sub.current_period_end).toLocaleDateString("en-US", { month: "short", day: "numeric" })}. ${remaining} designs remaining — use them before they reset!`,
          action_url: "/client/subscribe",
        }).catch((e) => console.error("[cron] Pre-renewal notify error:", e));
      }

      // Email client
      if (clientEmail) {
        await emailSubscriptionRenewing(
          clientEmail,
          planCfg.label,
          planCfg.price,
          PRE_RENEWAL_DAYS,
          remaining
        );
      }

      // Build admin summary line
      const endDate = new Date(sub.current_period_end).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      adminAlertLines.push(
        `• ${company} — ${planCfg.label} ($${planCfg.price}/mo) → renews ${endDate}, ${remaining} designs left`
      );

      preRenewalAlert.push(sub.id);
    }

    // Batched admin alert
    if (adminAlertLines.length > 0) {
      const count = adminAlertLines.length;
      const summary = `${count} subscription${count > 1 ? "s" : ""} renewing in ${PRE_RENEWAL_DAYS} days:\n${adminAlertLines.join("\n")}`;
      await notifyRole("admin", {
        type: "system",
        title: `📅 ${count} subscription${count > 1 ? "s" : ""} renewing in ${PRE_RENEWAL_DAYS} days`,
        body: summary,
        action_url: "/admin/subscriptions",
      }).catch((e) => console.error("[cron] Admin pre-renewal alert error:", e));
    }

    // ── Phase 1: Auto-renew subscriptions that just ended ──────
    const { data: justEnded, error: justEndedError } = await supabase
      .from("client_subscriptions")
      .select("*, clients:client_id(user_id, users(email))")
      .eq("status", "active")
      .lte("current_period_end", now.toISOString())
      .gte("current_period_end", graceStart.toISOString());
    if (justEndedError) throw new Error(justEndedError.message);

    for (const sub of justEnded ?? []) {
      const planConfig = planFor(sub.plan);
      if (!planConfig) continue;

      const maxRollover = Math.floor(sub.designs_total / 2);
      const totalAvailable = sub.designs_total + (sub.designs_rolled_over || 0);
      const unused = totalAvailable - (sub.designs_used || 0);
      const rolledOver = Math.max(0, Math.min(unused, maxRollover));

      const newStart = new Date(
        Math.max(new Date(sub.current_period_end).getTime(), now.getTime())
      );
      const newEnd = new Date(newStart.getTime() + 30 * 24 * 3600000);

      await supabase
        .from("client_subscriptions")
        .update({
          designs_used: 0,
          designs_rolled_over: rolledOver,
          current_period_start: newStart.toISOString(),
          current_period_end: newEnd.toISOString(),
          updated_at: now.toISOString(),
        })
        .eq("id", sub.id);

      // New invoice
      const invoiceAmount = planConfig.price;
      await supabase.from("invoices").insert({
        client_id: sub.client_id,
        amount: invoiceAmount,
        currency: "USD",
        status: "pending",
        due_at: new Date(now.getTime() + 7 * 24 * 3600000).toISOString(),
        notes: `Subscription renewal: ${sub.plan} plan (${planConfig.designs} designs/mo) — $${invoiceAmount}/month${rolledOver > 0 ? `. ${rolledOver} designs rolled over.` : ""}`,
      });

      // Notify client
      const clientUser = (sub.clients as any)?.user_id;
      const clientEmail = (sub.clients as any)?.users?.email;
      if (clientUser) {
        const rolloverNote = rolledOver > 0 ? ` ${rolledOver} unused designs carried over.` : "";
        await notifyUser(clientUser, {
          type: "system",
          title: `Subscription renewed — ${sub.plan.toUpperCase()}`,
          body: `Your plan renewed. ${planConfig.designs} designs available.${rolloverNote} Invoice: $${invoiceAmount}.`,
          action_url: "/client/subscribe",
        }).catch((e) => console.error("[cron] Renewal notify error:", e));
      }
      // Send renewal email
      if (clientEmail) {
        await emailSubscriptionRenewed(
          clientEmail,
          planConfig.label,
          planConfig.price,
          planConfig.designs
        );
      }

      renewed.push(sub.id);
    }

    // ── Phase 2: Grace period reminders (3 days before suspension) ──
    const threeDaysBeforeSuspend = new Date(now.getTime() - 4 * 24 * 3600000); // ended 4+ days ago
    const { data: inGrace, error: inGraceError } = await supabase
      .from("client_subscriptions")
      .select("*, clients:client_id(user_id, users(email))")
      .eq("status", "active")
      .lte("current_period_end", threeDaysBeforeSuspend.toISOString())
      .gte("current_period_end", graceStart.toISOString());
    if (inGraceError) throw new Error(inGraceError.message);

    for (const sub of inGrace ?? []) {
      const clientUser = (sub.clients as any)?.user_id;
      const daysLeft = Math.max(
        1,
        Math.ceil(
          (new Date(sub.current_period_end).getTime() + GRACE_DAYS * 24 * 3600000 - now.getTime()) /
            (24 * 3600000)
        )
      );

      if (clientUser) {
        await notifyUser(clientUser, {
          type: "system",
          title: `Subscription expiring — ${daysLeft} day${daysLeft > 1 ? "s" : ""} left`,
          body: `Your ${sub.plan.toUpperCase()} plan's grace period ends in ${daysLeft} day${daysLeft > 1 ? "s" : ""}. Renew now to keep your credits.`,
          action_url: "/client/subscribe",
        }).catch((e) => console.error("[cron] Grace notify error:", e));
        reminded.push(sub.id);
      }

      // Email reminder
      const userEmail = (sub.clients as any)?.users?.email;
      if (userEmail) {
        const remaining = sub.designs_total - sub.designs_used + (sub.designs_rolled_over || 0);
        await emailSubscriptionExpiring(
          userEmail,
          sub.plan.toUpperCase(),
          daysLeft,
          remaining
        ).catch(() => {});
      }
    }

    // ── Phase 3: Suspend after grace period expires ──
    const { data: graceExpired, error: graceExpiredError } = await supabase
      .from("client_subscriptions")
      .select("*, clients:client_id(user_id, users(email))")
      .eq("status", "active")
      .lte("current_period_end", graceStart.toISOString())
      .gte("current_period_end", abandonStart.toISOString());
    if (graceExpiredError) throw new Error(graceExpiredError.message);

    for (const sub of graceExpired ?? []) {
      await supabase
        .from("client_subscriptions")
        .update({
          status: "paused",
          updated_at: now.toISOString(),
        })
        .eq("id", sub.id);

      const clientUser = (sub.clients as any)?.user_id;
      if (clientUser) {
        await notifyUser(clientUser, {
          type: "system",
          title: "Subscription paused — grace period expired",
          body: `Your ${sub.plan.toUpperCase()} plan has been paused. Reactivate within ${ABANDON_DAYS - GRACE_DAYS} days to keep your rolled-over credits.`,
          action_url: "/client/subscribe",
        }).catch((e) => console.error("[cron] Pause notify error:", e));
      }
      paused.push(sub.id);
    }

    // ── Phase 4: Cancel abandoned subscriptions ──
    const { data: abandoned, error: abandonedError } = await supabase
      .from("client_subscriptions")
      .select("*")
      .in("status", ["paused", "active"])
      .lte("current_period_end", abandonStart.toISOString());
    if (abandonedError) throw new Error(abandonedError.message);

    for (const sub of abandoned ?? []) {
      await supabase
        .from("client_subscriptions")
        .update({
          status: "expired",
          designs_rolled_over: 0,
          updated_at: now.toISOString(),
        })
        .eq("id", sub.id);

      expired.push(sub.id);
    }

    return monitor.success({
      preRenewalAlerts: preRenewalAlert.length,
      renewed: renewed.length,
      reminded: reminded.length,
      paused: paused.length,
      expired: expired.length,
    });
  } catch (err) {
    return monitor.error(err);
  }
}
