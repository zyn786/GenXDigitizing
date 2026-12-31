// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { RUNNING } from "@/lib/subscriptions";
import { dropRenewalBills } from "@/lib/plan-renewal";

export async function POST(req: NextRequest) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Parse body
    let reason: string | null = null;
    let notes: string | null = null;
    let adminClientId: string | null = null;
    let adminClientEmail: string | null = null;
    let subId: string | null = null;
    try {
      const body = await req.json();
      reason = body.reason || null;
      notes = body.notes || null;
      adminClientId = body.clientId || null;
      adminClientEmail = body.clientEmail || null;
      subId = body.subId || null;
    } catch {
      // body is optional
    }

    const isAdminAction = !!(adminClientId && adminClientEmail);

    let clientId: string;
    let clientEmail: string;

    if (isAdminAction) {
      // Verify caller is admin
      const { data: callerProfile } = await supabase
        .from("users")
        .select("role")
        .eq("id", user.id)
        .single();

      if (!callerProfile || callerProfile.role !== "admin") {
        return NextResponse.json(
          { error: "Only admins can cancel subscriptions for other clients" },
          { status: 403 }
        );
      }

      clientId = adminClientId;
      clientEmail = adminClientEmail;
      if (!reason) reason = "cancelled_by_admin";
    } else {
      // Client-initiated: look up client from session
      const { data: client } = await supabase
        .from("clients")
        .select("id")
        .eq("user_id", user.id)
        .single();

      if (!client) return NextResponse.json({ error: "Client profile not found" }, { status: 404 });
      clientId = client.id;
      clientEmail = user.email!;
    }

    const admin = createAdminClient();

    // ── Client-initiated: request cancellation (admin must approve) ──
    if (!isAdminAction) {
      const updatePayload: Record<string, unknown> = {
        status: "cancellation_requested",
        updated_at: new Date().toISOString(),
      };
      if (reason) updatePayload.cancellation_reason = reason;
      if (notes) updatePayload.cancellation_notes = notes;

      // The running plan. A new one waiting for payment is a separate choice.
      const ask = (status: string) =>
        admin
          .from("client_subscriptions")
          .update(updatePayload)
          .eq("client_id", clientId)
          .eq("status", status)
          .select("plan");
      let { data: subs, error: updateErr } = await ask("active");
      if (!updateErr && !subs?.length) ({ data: subs, error: updateErr } = await ask("pending"));

      if (updateErr) {
        console.error("[subscriptions/cancel] Update error:", updateErr);
        return NextResponse.json({ error: "Failed to request cancellation" }, { status: 500 });
      }

      if (subs?.length) {
        const planNames = subs.map((s) => s.plan).join(", ");
        const { notifyRole } = await import("@/lib/notify-helpers");
        // Notify admins: review needed
        await notifyRole("admin", {
          type: "system",
          title: "Cancellation review needed",
          body: `${clientEmail} wants to cancel their ${planNames} subscription.${reason ? ` Reason: ${reason}` : ""}`,
          action_url: "/admin/subscriptions",
        }).catch((e) => console.error("[cancel] Admin notify error:", e));

        // Send "request received" email to client
        const planLabel = subs[0].plan.toUpperCase();
        const { emailCancelRequested } = await import("@/lib/email/subscription");
        await emailCancelRequested(clientEmail, planLabel, reason || undefined, notes).catch((e) =>
          console.error("[cancel] Email failed:", e)
        );
      }

      return NextResponse.json({ ok: true, status: "cancellation_requested" });
    }

    // ── Admin-initiated: direct cancel (no review needed) ──
    const updatePayload: Record<string, unknown> = {
      status: "cancelled",
      updated_at: new Date().toISOString(),
    };
    if (reason) updatePayload.cancellation_reason = reason;
    if (notes) updatePayload.cancellation_notes = notes;

    // With subId only that plan ends: turning down a request must not end the
    // plan the customer is using.
    let query = admin
      .from("client_subscriptions")
      .update(updatePayload)
      .eq("client_id", clientId)
      .in("status", ["active", "pending", "paused", "cancellation_requested"]);
    if (subId) query = query.eq("id", subId);
    const { data: subs, error: updateErr } = await query.select("plan");

    if (updateErr) {
      console.error("[subscriptions/cancel] Update error:", updateErr);
      return NextResponse.json({ error: "Failed to cancel subscription" }, { status: 500 });
    }

    // Reset extra credits on cancellation, unless a plan is still running
    const { data: left, error: leftErr } = await admin
      .from("client_subscriptions")
      .select("id")
      .eq("client_id", clientId)
      .in("status", [...RUNNING, "paused"])
      .limit(1);
    if (leftErr) console.error("[subscriptions/cancel] plans left:", leftErr.message);
    if (subs?.length && !leftErr && !left.length && reason !== "rejected_by_admin") {
      await admin.from("clients").update({ credit_balance: 0 }).eq("id", clientId);
      await dropRenewalBills(admin, clientId).catch((e) =>
        console.error("[subscriptions/cancel] renewal invoice:", e)
      );
    }

    // Send cancellation email
    if (subs?.length) {
      const planLabel = subs[0].plan.toUpperCase();
      const reasonLabel = reason || "Not specified";
      const { emailSubscriptionCancelled } = await import("@/lib/email/subscription");
      await emailSubscriptionCancelled(clientEmail, planLabel, reasonLabel, notes).catch((e) =>
        console.error("[cancel] Email failed:", e)
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[subscriptions/cancel]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
