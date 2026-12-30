// @ts-nocheck
export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { refundInvoice, settleInvoice } from "@/lib/payments/settle";
import { MANUAL_METHODS } from "@/lib/payments/method";

/**
 * Staff change an invoice by hand. "Paid" goes through lib/payments/settle.ts,
 * the same path PayPal uses, so a manual payment also grants credits,
 * activates a plan and sends the receipt. The old code here looked for the
 * customer's email in a query that never selected it, so no receipt was sent,
 * and pressing the button twice counted the payment twice.
 */
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const user = await getAdminUser().catch(() => null);
  if (!user || !["admin", "crm"].includes(user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { status, paid_at, method, reference } = await req.json().catch(() => ({}));
  if (!["paid", "pending", "failed", "refunded"].includes(status)) {
    return NextResponse.json({ error: "A valid status is required" }, { status: 400 });
  }
  const db = createAdminClient();
  let changes: string[] = [];

  if (status === "paid") {
    const paidAt =
      paid_at && !Number.isNaN(Date.parse(paid_at)) ? new Date(paid_at).toISOString() : undefined;
    const result = await settleInvoice(db, {
      invoiceId: id,
      method: MANUAL_METHODS.includes(method) ? method : "other",
      reference: typeof reference === "string" ? reference : null,
      paidAt,
      byStaff: true,
    });
    if (result === "not_found")
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    if (result === "already_paid")
      return NextResponse.json({ error: "This invoice is already paid." }, { status: 409 });
    if (result !== "paid")
      return NextResponse.json(
        { error: "This invoice could not be marked paid." },
        { status: 409 }
      );
  } else {
    // A paid invoice can only be refunded. Moving it back to unpaid would let it be
    // paid again, which grants the credits or plan a second time.
    let changed: boolean;
    if (status === "refunded") {
      const refund = await refundInvoice(db, id);
      if (refund.result === "error")
        return NextResponse.json({ error: "Update failed" }, { status: 500 });
      changed = refund.result === "refunded";
      changes = refund.changes;
    } else {
      const { data, error } = await db
        .from("invoices")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", id)
        .in("status", ["pending", "failed"])
        .select("id");
      if (error) return NextResponse.json({ error: "Update failed" }, { status: 500 });
      changed = Boolean(data?.length);
    }
    if (!changed) {
      const { data: current } = await db
        .from("invoices")
        .select("status")
        .eq("id", id)
        .maybeSingle();
      if (!current) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
      return NextResponse.json(
        { error: `This invoice is ${current.status} and cannot be changed to ${status}.` },
        { status: 409 }
      );
    }
  }
  const { error: auditErr } = await db.from("audit_logs").insert({
    action: `invoice_status:${status}`,
    entity: "invoices",
    entity_id: id,
    user_id: user.id,
    new_data: { status, method: method ?? null, reference: reference ?? null },
  });
  if (auditErr) console.error("[invoice-status] audit log failed:", auditErr.message);
  return NextResponse.json({ success: true, changes });
}
