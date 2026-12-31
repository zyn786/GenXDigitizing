// @ts-nocheck
export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { cleanReference, REPORTED, reportedPayment } from "@/lib/payments/method";
import { checkRateLimit } from "@/lib/rate-limit";
import { notifyRole } from "@/lib/notify-helpers";
import { alertOwner } from "@/lib/whatsapp/alerts";

/** "I've sent the transfer." Tells the team; it never marks anything paid. */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const {
    data: { user },
  } = await createClient().auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!checkRateLimit("report-payment", user.id, 6, 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many reports. Please message us instead." },
      { status: 429 }
    );
  }

  const reference = cleanReference((await req.json().catch(() => ({}))).reference);
  const db = createAdminClient();
  const { data: inv, error } = await db
    .from("invoices")
    .select("id, invoice_number, amount, status, notes, clients ( users ( id, full_name ) )")
    .eq("id", id)
    .maybeSingle();
  if (error || !inv || inv.clients?.users?.id !== user.id) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  if (inv.status !== "pending") {
    return NextResponse.json(
      { error: "This invoice is not waiting for payment." },
      { status: 409 }
    );
  }
  if (reportedPayment(inv.notes) !== null) return NextResponse.json({ ok: true });

  const line = `${REPORTED} - ${reference || "no reference given"}`;
  const { error: updErr } = await db
    .from("invoices")
    .update({
      notes: [inv.notes, line].filter(Boolean).join("\n"),
      updated_at: new Date().toISOString(),
    })
    .eq("id", inv.id)
    .eq("status", "pending");
  if (updErr)
    return NextResponse.json({ error: "Could not send. Please try again." }, { status: 500 });

  const who = inv.clients.users.full_name ?? "A client";
  await Promise.all([
    await notifyRole("admin", {
      type: "payment",
      title: `Check payment for ${inv.invoice_number}`,
      body: `${who} says they sent $${Number(inv.amount).toFixed(2)}. Reference: ${reference || "none"}.`,
      action_url: "/admin/invoices",
    }).catch(console.error),
    alertOwner({
      title: `Check payment ${inv.invoice_number}`,
      lines: [
        `${who} says they sent $${Number(inv.amount).toFixed(2)}`,
        `Reference: ${reference || "none"}`,
      ],
      path: "/admin/invoices",
    }),
  ]);
  return NextResponse.json({ ok: true });
}
