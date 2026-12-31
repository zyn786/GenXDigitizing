// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { dropRenewalBills } from "@/lib/plan-renewal";

/**
 * POST /api/subscriptions/cancel-review
 * Admins approve or deny a client's cancellation request. A client can deny
 * their own, which withdraws it.
 * Body: { subId: string, action: "approve" | "deny" }
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Verify admin
    const { data: callerProfile } = await supabase
      .from("users")
      .select("role")
      .eq("id", user.id)
      .single();

    const isAdmin = callerProfile?.role === "admin";

    const { subId, action } = await req.json();
    if (!subId || !["approve", "deny"].includes(action)) {
      return NextResponse.json(
        { error: "Missing subId or invalid action (approve|deny)" },
        { status: 400 }
      );
    }

    if (!isAdmin && action !== "deny") {
      return NextResponse.json({ error: "Admin only" }, { status: 403 });
    }

    const admin = createAdminClient();

    // Fetch the subscription with client info
    const { data: sub, error: fetchErr } = await admin
      .from("client_subscriptions")
      .select("*, clients:client_id(user_id, user:user_id(email))")
      .eq("id", subId)
      .eq("status", "cancellation_requested")
      .single();

    if (fetchErr || !sub) {
      console.error("[cancel-review] Fetch error:", fetchErr);
      return NextResponse.json({ error: "Cancellation request not found" }, { status: 404 });
    }

    const clientEmail = (sub.clients as any)?.user?.email || "";
    const clientUserId = (sub.clients as any)?.user_id;
    if (!isAdmin && clientUserId !== user.id) {
      return NextResponse.json({ error: "Cancellation request not found" }, { status: 404 });
    }
    const planLabel = sub.plan.toUpperCase();
    const reason = sub.cancellation_reason || "Not specified";
    const notes = sub.cancellation_notes || null;

    if (action === "approve") {
      await admin
        .from("client_subscriptions")
        .update({
          status: "cancelled",
          updated_at: new Date().toISOString(),
        })
        .eq("id", subId);

      // Reset extra credits on cancellation
      if (sub.client_id) {
        await admin.from("clients").update({ credit_balance: 0 }).eq("id", sub.client_id);
        await dropRenewalBills(admin, sub.client_id).catch((e) =>
          console.error("[cancel-review] renewal invoice:", e)
        );
      }

      // Notify client with web push
      if (clientUserId) {
        const { notifyUser } = await import("@/lib/notify-helpers");
        await notifyUser(clientUserId, {
          type: "system",
          title: "Subscription cancelled",
          body: `Your ${planLabel} plan cancellation has been processed. Any extra credits have been cleared.`,
          action_url: "/client/subscribe",
        }).catch((e) => console.error("[cancel-review] Client notify error:", e));
      }

      // Send cancellation email
      const { emailSubscriptionCancelled } = await import("@/lib/email/subscription");
      await emailSubscriptionCancelled(clientEmail, planLabel, reason, notes).catch((e) =>
        console.error("[cancel-review] Email failed:", e)
      );

      return NextResponse.json({ ok: true, status: "cancelled" });
    }

    // action === "deny"
    const { error: keepErr } = await admin
      .from("client_subscriptions")
      .update({
        status: "active",
        cancellation_reason: isAdmin ? "request_denied" : null,
        cancellation_notes: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", subId)
      .eq("status", "cancellation_requested");
    if (keepErr) {
      console.error("[cancel-review] Keep error:", keepErr.message);
      return NextResponse.json({ error: "Could not keep the plan" }, { status: 500 });
    }

    if (!isAdmin) {
      const { notifyRole } = await import("@/lib/notify-helpers");
      await notifyRole("admin", {
        type: "system",
        title: "Customer keeps their plan",
        body: `${clientEmail} withdrew the request to cancel their ${planLabel} plan.`,
        action_url: "/admin/subscriptions",
      }).catch((e) => console.error("[cancel-review] Admin notify error:", e));
      return NextResponse.json({ ok: true, status: "active" });
    }

    // Notify client with web push
    if (clientUserId) {
      const { notifyUser } = await import("@/lib/notify-helpers");
      await notifyUser(clientUserId, {
        type: "system",
        title: "Cancellation request denied",
        body: "Your cancellation request was denied. Your plan remains active. Contact support if you have questions.",
        action_url: "/client/subscribe",
      }).catch((e) => console.error("[cancel-review] Client notify error:", e));
    }

    return NextResponse.json({ ok: true, status: "active" });
  } catch (err) {
    console.error("[subscriptions/cancel-review]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
