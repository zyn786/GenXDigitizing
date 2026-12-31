// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { alertOwner } from "@/lib/whatsapp/alerts";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { PLAN_CONFIG } from "@/lib/plans";
import { loadPlanPrices } from "@/lib/plan-prices";
import { emailSubscriptionRequested } from "@/lib/email/subscription";
import { loadPaypalLink } from "@/lib/payments/options";
import { reportedPayment } from "@/lib/payments/method";
import { RUNNING, dropOlderRequests, requestedPlan } from "@/lib/subscriptions";

export async function POST(req: NextRequest) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { plan, clientId } = await req.json();
    if (!plan || !PLAN_CONFIG[plan])
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    if (!clientId) return NextResponse.json({ error: "Client ID required" }, { status: 400 });

    const admin = createAdminClient();
    const config = { ...PLAN_CONFIG[plan], price: (await loadPlanPrices(admin))[plan] };

    // Verify client belongs to this user
    const { data: client } = await admin
      .from("clients")
      .select("id, user_id")
      .eq("id", clientId)
      .single();
    if (!client || client.user_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Check for resubscribe cooldown (prevent subscription hopping for free credits)
    // Also blocks re-subscribe while a cancellation request is pending review
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 3600000).toISOString();
    // Read a list, not maybeSingle(): with two matching rows (say a plan change
    // and a cancellation in the same month) maybeSingle() errors, returns no
    // data, and the cooldown was silently skipped.
    const { data: recentRows, error: cooldownErr } = await admin
      .from("client_subscriptions")
      .select("id, plan, status, updated_at, cancellation_reason")
      .eq("client_id", clientId)
      .in("status", ["cancelled", "cancellation_requested"])
      .eq("plan", plan)
      .gte("updated_at", thirtyDaysAgo)
      .order("updated_at", { ascending: false })
      .limit(10);
    if (cooldownErr) {
      console.error("[subscriptions/checkout] cooldown check:", cooldownErr.message);
      return NextResponse.json(
        { error: "Could not check your plan history. Please try again." },
        { status: 500 }
      );
    }

    // A request that was replaced before it was paid never ran, so it does not count.
    const recent = (recentRows ?? []).filter((r) => r.cancellation_reason !== "request_replaced");
    if (recent.length > 0) {
      const isPendingReview = recent.some((r) => r.status === "cancellation_requested");
      return NextResponse.json(
        {
          error: isPendingReview
            ? `You have a pending cancellation request for the ${plan} plan. Please wait for review or choose a different plan.`
            : `You recently cancelled a ${plan} plan. Please wait 30 days before re-subscribing to the same plan, or choose a different plan.`,
        },
        { status: 429 }
      );
    }

    const [running, open] = await Promise.all([
      admin
        .from("client_subscriptions")
        .select("plan, status")
        .eq("client_id", clientId)
        .in("status", [...RUNNING, "paused"]),
      admin
        .from("invoices")
        .select("id, notes")
        .eq("client_id", clientId)
        .eq("status", "pending")
        .ilike("notes", "Subscription:%"),
    ]);
    if (running.error || open.error) {
      console.error("[subscriptions/checkout] open plans:", running.error ?? open.error);
      return NextResponse.json(
        { error: "Could not check your current plan. Please try again." },
        { status: 500 }
      );
    }
    const same = running.data.find((s) => s.plan === plan);
    if (same) {
      return NextResponse.json(
        {
          error:
            same.status === "paused"
              ? `Your ${config.label} plan is paused. Pay its invoice, or message us, to start it again.`
              : `You are already on the ${config.label} plan.`,
        },
        { status: 409 }
      );
    }
    const unpaid = open.data.filter((i) => requestedPlan(i.notes));
    if (unpaid.some((i) => reportedPayment(i.notes) !== null)) {
      return NextResponse.json(
        {
          error:
            "We are still checking a plan payment you reported. Please message us to change it.",
        },
        { status: 409 }
      );
    }

    // Create new subscription, waiting for payment. The running plan is left
    // alone: it ends when this one starts (lib/payments/settle.ts).
    const { data: sub, error: subErr } = await admin
      .from("client_subscriptions")
      .insert({
        client_id: clientId,
        plan,
        designs_total: config.designs,
        designs_used: 0,
        designs_rolled_over: 0,
        status: "pending",
        current_period_start: new Date().toISOString(),
        current_period_end: new Date(Date.now() + 30 * 24 * 3600000).toISOString(),
      })
      .select()
      .single();

    if (subErr || !sub) {
      console.error("[subscriptions/checkout] Insert error:", subErr);
      return NextResponse.json({ error: "Failed to create subscription" }, { status: 500 });
    }

    // Create invoice — use admin client
    const { data: invoice, error: invErr } = await admin
      .from("invoices")
      .insert({
        client_id: clientId,
        amount: config.price,
        currency: "USD",
        status: "pending",
        due_at: new Date(Date.now() + 7 * 24 * 3600000).toISOString(),
        notes: `Subscription: ${plan} plan (${config.designs} designs/mo) — $${config.price}/month`,
      })
      .select("id")
      .single();
    if (invErr) {
      // A request nobody can pay is no use: take it back and keep the earlier one.
      console.error("[subscriptions/checkout] Invoice insert error:", invErr);
      const { error: undoErr } = await admin
        .from("client_subscriptions")
        .update({ status: "cancelled", cancellation_reason: "request_replaced" })
        .eq("id", sub.id);
      if (undoErr) console.error("[subscriptions/checkout] undo:", undoErr.message);
      return NextResponse.json(
        { error: "Could not create the invoice. Please try again." },
        { status: 500 }
      );
    }

    // An earlier request that was never paid would only be confusing now.
    await dropOlderRequests(
      admin,
      clientId,
      sub.id,
      unpaid.map((i) => i.id)
    ).catch((e) => console.error("[subscriptions/checkout] older requests:", e));

    // Notify admins with push
    const { notifyRole, notifyUser } = await import("@/lib/notify-helpers");
    await notifyRole("admin", {
      type: "system",
      title: `New ${plan} subscription — ${user.email}`,
      body: `${user.email} requested ${plan} plan ($${config.price}/mo, ${config.designs} designs). Action: send payment link or activate directly.`,
      action_url: "/admin/subscriptions",
    }).catch((e) => console.error("[checkout] Admin notify error:", e));

    await alertOwner({
      title: `Plan requested: ${config.label}`,
      lines: [user.email, `$${config.price} a month · ${config.designs} designs`],
      path: "/admin/subscriptions",
    });

    // Notify client with push
    await notifyUser(user.id, {
      type: "system",
      title: "Plan requested — " + PLAN_CONFIG[plan].label + " Plan",
      body: `Your ${PLAN_CONFIG[plan].label} plan ($${config.price}/mo, ${config.designs} designs) is pending. Complete payment to activate your plan.`,
      action_url: "/client/subscribe",
    }).catch((e) => console.error("[checkout] Client notify error:", e));

    // Fetch payment link with 72h expiry
    const payLink = await loadPaypalLink(admin);
    const expiresAt = new Date(Date.now() + 72 * 3600000).toISOString();

    // Send welcome email
    await emailSubscriptionRequested(
      user.email!,
      PLAN_CONFIG[plan].label,
      config.price,
      config.designs
    ).catch((e) => console.error("[checkout] Welcome email failed:", e));

    // Audit log
    admin
      .from("audit_logs")
      .insert({
        user_id: user.id,
        action: "subscription_requested",
        entity: "subscription",
        entity_id: sub.id,
        new_data: { plan, clientId, designs: config.designs, price: config.price },
      })
      .then(() => {})
      .catch((e) => console.error("[checkout] Audit log error:", e));

    return NextResponse.json({
      ok: true,
      subscription: sub,
      invoiceId: invoice?.id ?? null,
      paymentLink: payLink,
      paymentLinkExpiresAt: payLink ? expiresAt : null,
    });
  } catch (err) {
    console.error("[subscriptions/checkout]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
