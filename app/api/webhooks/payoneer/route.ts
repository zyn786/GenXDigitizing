// @ts-nocheck
export const runtime = "nodejs";
import { NextRequest, NextResponse } from "next/server";
import { alertCustomer, alertOwner } from "@/lib/whatsapp/alerts";
import { createAdminClient } from "@/lib/supabase/server";
import { verifyPayoneerWebhookSignature } from "@/lib/payoneer/client";
import { generateInvoicePDF } from "@/lib/pdf/invoice";
import { emailPaymentConfirmed, emailNewOrderAlert } from "@/lib/email";
import type { PayoneerWebhookPayload } from "@/types";

export async function POST(req: NextRequest) {
  let rawBody: string;

  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json({ error: "Cannot read request body" }, { status: 400 });
  }

  // ── Verify signature ────────────────────────────────────────
  const signature = req.headers.get("x-payoneer-signature");
  const isValid = verifyPayoneerWebhookSignature(rawBody, signature);

  // Rejected everywhere, not just in production. The old
  // `&& process.env.NODE_ENV === "production"` meant any deployment that was
  // not literally production accepted unsigned payment events.
  if (!isValid) {
    console.error("[payoneer-webhook] Invalid signature");
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: PayoneerWebhookPayload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { event_type, payment_id, order_id, amount, currency } = payload;

  // ── Log webhook ─────────────────────────────────────────────
  await supabase.from("audit_logs").insert({
    action: `payoneer_webhook:${event_type}`,
    entity: "invoices",
    entity_id: order_id,
    new_data: payload as Record<string, unknown>,
  });

  // ── Handle events ────────────────────────────────────────────

  if (event_type === "PAYMENT_COMPLETED" && payload.status === "SUCCESS") {
    // The amount is taken from OUR invoice row, never from the payload.
    //
    // This used to add the raw payload `amount` to the client's lifetime value
    // without comparing it to what was actually owed, and without coercing it
    // to a number — so a string amount concatenated (`100` + `"50"` → `"10050"`)
    // and a missing one produced `NaN`, which was then written to `clients.ltv`
    // and used to recompute the client's tier. A partial payment still marked
    // the invoice fully paid.
    // A list, not maybeSingle(): invoices.order_id lost its UNIQUE constraint
    // in 015, and with two invoices on one order maybeSingle() errored, this
    // returned 500, Payoneer retried forever and the payment never landed.
    // The unpaid invoice is the one being paid; if none is left, a paid one
    // makes this a redelivery.
    const { data: invoiceRows, error: readErr } = await supabase
      .from("invoices")
      .select(
        `
        id, amount, status, client_id, order_id,
        orders ( order_number, service_tier_id, turnaround,
          clients ( company_name, users ( email, full_name ) )
        )
      `
      )
      .eq("order_id", order_id)
      .order("created_at", { ascending: true });
    const invoiceRow =
      invoiceRows?.find((r) => r.status === "pending") ??
      invoiceRows?.find((r) => r.status === "paid") ??
      invoiceRows?.[0] ??
      null;

    if (readErr || !invoiceRow) {
      console.error("[payoneer-webhook] Invoice lookup failed:", readErr);
      return NextResponse.json({ error: "Invoice lookup failed" }, { status: 500 });
    }

    // Idempotency. Payoneer retries on any timeout or 5xx, and this handler can
    // 5xx part-way through its side effects — a redelivery used to mark the
    // invoice paid again, add to LTV twice, re-notify the client and every
    // admin, and regenerate and re-send the PDF. The status guard makes the
    // second delivery a no-op instead.
    if (invoiceRow.status === "paid") {
      return NextResponse.json({ received: true, duplicate: true });
    }

    if (invoiceRow.status !== "pending") {
      // Not something this webhook should be flipping to paid (draft,
      // cancelled, refunded). Acks so Payoneer stops retrying; logged so a
      // human can look.
      console.error(
        "[payoneer-webhook] Refusing to pay an invoice in status",
        invoiceRow.status,
        "for order",
        order_id
      );
      return NextResponse.json({ received: true, ignored: true });
    }

    const { data: invoice, error: invErr } = await supabase
      .from("invoices")
      .update({
        status: "paid",
        payoneer_ref: payment_id,
        paid_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", invoiceRow.id)
      .eq("status", "pending")
      .select(
        `
        *,
        orders ( order_number, status, service_tier_id, turnaround,
          clients ( company_name, users ( email, full_name ) )
        )
      `
      )
      .single();

    if (invErr || !invoice) {
      console.error("[payoneer-webhook] Invoice update failed:", invErr);
      return NextResponse.json({ error: "Invoice update failed" }, { status: 500 });
    }

    // Payment does NOT move the order.
    //
    // This used to reset the order to `submitted` for anything not already
    // delivered/cancelled/refunded — discarding the assignment, the
    // in-progress timestamp and the QA sign-off of an order that was in
    // `assigned`, `in_progress`, `review` or `approved`, and putting it back in
    // the assignment queue. The transition table in
    // app/api/orders/[id]/status/route.ts has no edge into `submitted` from
    // those states, so it bypassed the state machine. What payment unlocks is
    // the customer's download, which is gated on `invoices.status = 'paid'` by
    // 006_payment_gating_rls.sql — not on the order status.

    // Update client LTV from the invoice's own amount.
    const clientId = invoice.client_id;
    const paid = Number(invoice.amount);
    if (clientId && Number.isFinite(paid)) {
      const { data: client } = await supabase
        .from("clients")
        .select("ltv")
        .eq("id", clientId)
        .single();

      if (client) {
        const newLtv = Number(client.ltv ?? 0) + paid;
        const { error: ltvErr } = await supabase
          .from("clients")
          .update({
            ltv: newLtv,
            tier: (newLtv >= 500 ? "vip" : newLtv >= 50 ? "active" : "new") as any,
          })
          .eq("id", clientId);

        // Reported rather than swallowed: the invoice is already marked paid,
        // so a silent failure here leaves the two permanently disagreeing.
        if (ltvErr)
          console.error("[payoneer-webhook] LTV update failed:", ltvErr.message ?? ltvErr);
      }
    }

    // What the customer and admins are told comes from our invoice too, not
    // from the payload (which can be a string, missing, or a partial amount).
    const paidAmount = Number.isFinite(paid) ? paid : Number(amount);
    const paidCurrency = invoice.currency || currency || "USD";

    // Notify client
    const order = invoice.orders as any;
    const clientUser = order?.clients?.users;
    const clientEmail = clientUser?.email;
    const clientName = clientUser?.full_name ?? "there";

    if (clientEmail) {
      // In-app notification
      const { data: clientRow } = await supabase
        .from("clients")
        .select("user_id")
        .eq("id", clientId)
        .single();

      if (clientRow) {
        await supabase.from("notifications").insert({
          user_id: clientRow.user_id,
          type: "payment",
          title: "Payment confirmed",
          body: `Payment of $${paidAmount} ${paidCurrency} received for order ${order?.order_number}.`,
          action_url: "/client/invoices",
        });
      }

      // Generate invoice PDF and upload to storage
      let pdfBuffer: Buffer | null = null;
      let pdfUrl = invoice.pdf_url;

      try {
        const pdfData = {
          invoiceNumber: invoice.invoice_number,
          orderNumber: order?.order_number ?? order_id,
          issuedAt: invoice.created_at ?? new Date().toISOString(),
          dueAt: invoice.due_at ?? new Date().toISOString(),
          paidAt: new Date().toISOString(),
          status: "paid",
          clientName: clientName,
          clientEmail: clientEmail ?? "",
          clientCompany: order?.clients?.company_name ?? "Client",
          clientCountry: "",
          serviceName: order?.service_tiers?.label ?? "Order",
          serviceSize: order?.service_tiers?.size_desc ?? "",
          turnaround: order?.turnaround ?? "standard",
          outputFormat: order?.output_format ?? "",
          amount: paidAmount,
          currency: paidCurrency,
          companyName: "genxdigitizing",
          companyEmail: "support@genxdigitizing.com",
          companyWebsite: "genxdigitizing.com",
        };

        pdfBuffer = await generateInvoicePDF(pdfData);

        // Upload PDF to Supabase Storage
        const { error: uploadErr } = await supabase.storage
          .from("invoices")
          .upload(`${invoice.id}.pdf`, pdfBuffer, {
            contentType: "application/pdf",
            upsert: true,
          });

        if (!uploadErr) {
          const { data: urlData } = supabase.storage
            .from("invoices")
            .getPublicUrl(`${invoice.id}.pdf`);
          pdfUrl = urlData?.publicUrl ?? null;

          if (pdfUrl) {
            await supabase
              .from("invoices")
              .update({ pdf_url: pdfUrl, updated_at: new Date().toISOString() })
              .eq("id", invoice.id);
          }
        }
      } catch (pdfErr) {
        console.error("[payoneer-webhook] PDF generation failed:", pdfErr);
        // Non-fatal: continue to send email without attachment
      }

      // Email with PDF attachment
      emailPaymentConfirmed({
        to: clientEmail,
        clientName,
        orderNumber: order?.order_number ?? order_id,
        invoiceNumber: invoice.invoice_number,
        amount: paidAmount,
        currency: paidCurrency,
        payoneerRef: payment_id,
        pdfUrl: pdfUrl ?? undefined,
        pdfAttachment: pdfBuffer
          ? {
              filename: `invoice-${invoice.invoice_number}.pdf`,
              content: pdfBuffer,
            }
          : undefined,
      }).catch(console.error);
    }

    // Notify admins
    const { data: admins } = await supabase
      .from("users")
      .select("id, email")
      .eq("role", "admin")
      .eq("is_active", true);

    if (admins && admins.length > 0) {
      await supabase.from("notifications").insert(
        admins.map((a) => ({
          user_id: a.id,
          type: "payment",
          title: `Payment received — ${order?.order_number}`,
          body: `$${paidAmount} ${paidCurrency} via Payoneer. Order ready to assign.`,
          action_url: `/admin/orders`,
        }))
      );

      emailNewOrderAlert({
        to: admins.map((a) => a.email),
        orderNumber: order?.order_number ?? order_id,
        clientName: order?.clients?.company_name ?? "Client",
        serviceName: order?.service_tier_id ?? "Order",
        price: paidAmount,
        turnaround: order?.turnaround ?? "standard",
      }).catch(console.error);
    }

    await Promise.all([
      alertOwner({
        title: `Payment received ${order?.order_number ?? ""}`.trim(),
        lines: [`$${paidAmount} ${paidCurrency}`, `Client: ${clientName}`],
        path: `/admin/orders/${order_id}`,
      }),
      alertCustomer(supabase, {
        clientId,
        name: clientUser?.full_name,
        orderNumber: order?.order_number ?? invoice.invoice_number,
        update: order?.status === "delivered" ? "paid" : "paid_early",
      }),
    ]);

    return NextResponse.json({ received: true, event: event_type, order_id });
  }

  if (event_type === "PAYMENT_REFUNDED") {
    await supabase
      .from("invoices")
      .update({ status: "refunded", updated_at: new Date().toISOString() })
      .eq("order_id", order_id);

    await supabase
      .from("orders")
      .update({ status: "refunded", updated_at: new Date().toISOString() })
      .eq("id", order_id);

    // Notify client about refund
    const { data: refundInvoice } = await supabase
      .from("invoices")
      .select(
        "client_id, invoice_number, orders ( order_number, clients ( users ( id, full_name ) ) )"
      )
      .eq("order_id", order_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (refundInvoice) {
      const clientUser = (refundInvoice.orders as any)?.clients?.users;
      if (clientUser?.id) {
        // No `.catch()` here: a Postgrest builder is a thenable, not a
        // Promise — it has no `catch` method, so `.catch(console.error)`
        // threw a TypeError that 500'd the whole request. Payoneer then
        // retried the refund forever and the client was never told.
        // (Same trap documented at app/api/webhooks/resend/route.ts.)
        const { error: notifyErr } = await supabase.from("notifications").insert({
          user_id: clientUser.id,
          type: "payment",
          title: "Payment refunded",
          body: `Your payment of $${amount} ${currency} for order ${(refundInvoice.orders as any)?.order_number ?? order_id} has been refunded.`,
          action_url: "/client/invoices",
        });
        if (notifyErr) {
          console.error("[payoneer-webhook] Refund notification failed:", notifyErr.message);
        }
      }
    }

    return NextResponse.json({ received: true, event: event_type });
  }

  // Unknown event — still 200 so Payoneer doesn't retry
  return NextResponse.json({ received: true, event: event_type, handled: false });
}

/**
 * Liveness check.
 *
 * `NextResponse.json(...)` returns a Response, not a Promise, so the
 * `.catch(console.error)` that used to be chained here threw a TypeError and
 * this endpoint could never return at all — every ping was a 500.
 *
 * The body is also just `status` now. It used to report the deployment
 * environment to any anonymous caller; the same value is already shown to
 * admins at /admin/settings, where it belongs.
 */
export async function GET() {
  return NextResponse.json({ status: "ok" });
}
