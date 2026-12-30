// @ts-nocheck
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PayPal webhook. The return page normally finishes a payment; this covers the
 * customer who closes the tab, payments PayPal holds for review, and refunds.
 * 5xx asks PayPal to retry, so it is used only when a retry could help.
 */
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getCaptureStatus, readCapture, verifyPayPalWebhook } from "@/lib/payments/paypal";
import { completePayPalOrder, refundInvoice, settlePayPalCapture } from "@/lib/payments/settle";
import { encodePayment } from "@/lib/payments/method";
import { alertOwner } from "@/lib/whatsapp/alerts";

export async function POST(req: NextRequest) {
  let event;
  try {
    event = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    if (!(await verifyPayPalWebhook(req.headers, event))) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  } catch (e) {
    console.error("[paypal webhook] could not verify:", e);
    return NextResponse.json({ error: "Verification unavailable" }, { status: 503 });
  }

  const db = createAdminClient();
  const resource = event.resource ?? {};
  try {
    switch (event.event_type) {
      case "CHECKOUT.ORDER.APPROVED":
        await completePayPalOrder(db, String(resource.id));
        break;
      case "PAYMENT.CAPTURE.COMPLETED":
        if ((await settlePayPalCapture(db, readCapture(resource))) === "error") {
          return NextResponse.json({ error: "Could not record the payment" }, { status: 500 });
        }
        break;
      case "PAYMENT.CAPTURE.REFUNDED":
      case "PAYMENT.CAPTURE.REVERSED":
        await recordRefund(db, resource);
        break;
    }
    return NextResponse.json({ received: true });
  } catch (e) {
    console.error("[paypal webhook]", event.event_type, e);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

async function recordRefund(db, resource) {
  // A refund's "up" link is the capture it belongs to.
  const captureId = resource.links
    ?.find((l) => l.rel === "up")
    ?.href?.split("/captures/")[1]
    ?.split(/[/?]/)[0];
  const refs = [captureId, resource.id].filter(Boolean).map((id) => encodePayment("paypal", id));
  const { data: rows, error } = await db
    .from("invoices")
    .select("id, invoice_number, amount, order_id")
    .in("payoneer_ref", refs)
    .limit(1);
  if (error) throw new Error(error.message);
  const inv = rows?.[0];

  const amount = Math.abs(Number(resource.amount?.value));
  // Several partial refunds can add up to the whole payment.
  const full =
    inv &&
    (amount >= Number(inv.amount) ||
      (captureId ? (await getCaptureStatus(captureId)) === "REFUNDED" : false));
  let changes: string[] = [];
  if (full) {
    const refund = await refundInvoice(db, inv.id);
    if (refund.result === "error") throw new Error("could not record the refund");
    changes = refund.changes;
    if (inv.order_id) {
      const { error: e2 } = await db
        .from("orders")
        .update({ status: "refunded", updated_at: new Date().toISOString() })
        .eq("id", inv.order_id);
      if (e2) throw new Error(e2.message);
    }
  }
  await alertOwner({
    title: `PayPal refund ${inv?.invoice_number ?? ""}`.trim(),
    lines: [
      `${amount.toFixed(2)} ${resource.amount?.currency_code ?? ""}`,
      !inv && "No matching invoice.",
      inv && !full && "Partial refund. The invoice stays paid.",
      full && "The invoice is now refunded.",
      ...changes,
    ],
    path: "/admin/invoices",
  });
}
