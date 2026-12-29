// @ts-nocheck
export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { findCreditPack } from "@/lib/credit-packs";
import { createAdminClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { generateInvoicePDF } from "@/lib/pdf/invoice";
import { emailPaymentConfirmed, emailNewOrderAlert } from "@/lib/email";

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const user = await getAdminUser().catch(() => null);
    if (!user || !["admin", "crm"].includes(user.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();
    const invoiceId = params.id;
    const body = await req.json();
    const { status, paid_at } = body;

    if (!status) {
      return NextResponse.json({ error: "status is required" }, { status: 400 });
    }

    // Fetch invoice
    const { data: invoice, error: invErr } = await supabase
      .from("invoices")
      .select(
        `
        id, invoice_number, amount, status, notes,
        order_id, client_id,
        orders ( id, order_number, status ),
        clients ( id, users ( id, full_name ) )
      `
      )
      .eq("id", invoiceId)
      .single();

    if (invErr || !invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    // Update invoice
    const updates: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (paid_at) {
      updates.paid_at = paid_at;
    } else if (status === "paid") {
      updates.paid_at = new Date().toISOString();
    }

    const { error: updErr } = await supabase.from("invoices").update(updates).eq("id", invoiceId);

    if (updErr) {
      return NextResponse.json({ error: "Update failed" }, { status: 500 });
    }

    // When marked as paid: update order to submitted, notify client
    if (status === "paid") {
      const order = invoice.orders as any;
      const client = invoice.clients as any;
      const clientUser = client?.users;

      // Payment does NOT move the order.
      //
      // This used to reset the order to `submitted` whenever payment landed on
      // anything that was not already submitted/delivered/cancelled/refunded —
      // so paying an order sitting at `assigned`, `in_progress`, `review` or
      // `approved` silently discarded its assignment, its in-progress
      // timestamp and its QA sign-off, and put it back in the assignment
      // queue. The transition table in app/api/orders/[id]/status/route.ts has
      // no edge into `submitted` from any of those states, so this write also
      // bypassed the state machine entirely.
      //
      // It is also unnecessary: what payment unlocks is the customer's
      // download, and that is gated on `invoices.status = 'paid'` by the RLS
      // policy in 006_payment_gating_rls.sql and by the portal UI. Nothing
      // reads the order status to decide it.

      // Update client LTV
      if (invoice.client_id) {
        const { data: clientRow } = await supabase
          .from("clients")
          .select("ltv, credit_balance")
          .eq("id", invoice.client_id)
          .single();

        if (clientRow) {
          const newLtv = (clientRow.ltv ?? 0) + Number(invoice.amount);
          const updates: Record<string, unknown> = {
            ltv: newLtv,
            tier: (newLtv >= 500 ? "vip" : newLtv >= 50 ? "active" : "new") as any,
          };

          // Extra credits: add to credit_balance
          const notes = (invoice as any)?.notes || "";
          const creditMatch = notes.match(/Extra credits:\s*(\d+)\s*design credits/i);
          if (creditMatch) {
            const creditCount = parseInt(creditMatch[1], 10);
            // The note was written from request data before credit packs were
            // priced server-side. Grant only a real pack that was paid in full.
            const pack = findCreditPack(creditCount);
            if (pack && Number(invoice.amount) >= pack.price) {
              updates.credit_balance = (clientRow.credit_balance ?? 0) + creditCount;
            } else {
              console.error(
                "[invoice-status] credits NOT granted: invoice",
                invoiceId,
                "says",
                creditCount,
                "credits for",
                invoice.amount,
                "which matches no credit pack"
              );
            }
          }

          await supabase.from("clients").update(updates).eq("id", invoice.client_id);
        }
      }

      // Notify client with web push
      if (clientUser?.id) {
        const { notifyUser } = await import("@/lib/notify-helpers");
        // What payment unlocks is the DOWNLOAD, not the start of work — the
        // invoice is created when the order reaches QA review, by which point
        // the digitizing is already finished. The old wording ("Work will begin
        // shortly") told customers the opposite of what actually happens, and
        // linked to a page with no files on it.
        notifyUser(clientUser.id, {
          type: "payment",
          title: "Payment confirmed",
          body: `Your payment for ${order?.order_number || invoice.invoice_number || "Invoice #" + invoice.id.slice(0, 8)} has been received. Your digitized files are ready to download.`,
          action_url: "/client/my-orders",
        }).catch(console.error);
      }

      // Notify admins with web push
      const { notifyRole } = await import("@/lib/notify-helpers");
      // "Ready for assignment" was wrong for the same reason: assignment is the
      // `submitted → assigned` transition, reachable long before an invoice
      // exists. What this actually means is that the client can now download.
      notifyRole("admin", {
        type: "payment",
        title: `Payment received — ${order?.order_number || invoice.invoice_number || "Invoice #" + invoice.id.slice(0, 8)}`,
        body: `$${Number(invoice.amount).toFixed(0)} — the client can now download the output files.`,
        action_url: `/admin/orders`,
      }).catch(console.error);

      // Generate PDF and send email
      if (clientUser?.id || client?.user_id) {
        try {
          const clientEmail = clientUser?.email;
          if (clientEmail) {
            // Fetch full invoice data for PDF
            const { data: fullInvoice } = await supabase
              .from("invoices")
              .select(
                `
                *, orders (
                  order_number, turnaround, output_format, created_at,
                  service_tiers ( label, size_desc ),
                  clients ( company_name, country, users ( email, full_name ) )
                )
              `
              )
              .eq("id", invoiceId)
              .single();

            const o = fullInvoice?.orders as any;
            const pdfData = {
              invoiceNumber: invoice.invoice_number,
              orderNumber: o?.order_number ?? invoice.order_id,
              issuedAt: invoice.created_at ?? new Date().toISOString(),
              dueAt: (invoice as any).due_at ?? new Date().toISOString(),
              paidAt: new Date().toISOString(),
              status: "paid",
              clientName: clientUser?.full_name ?? client?.users?.full_name ?? "Client",
              clientEmail: clientEmail,
              clientCompany: o?.clients?.company_name ?? "Client",
              clientCountry: o?.clients?.country ?? "",
              serviceName: o?.service_tiers?.label ?? "Order",
              serviceSize: o?.service_tiers?.size_desc ?? "",
              turnaround: o?.turnaround ?? "standard",
              outputFormat: o?.output_format ?? "",
              amount: Number(invoice.amount),
              currency: "USD",
              companyName: "genxdigitizing",
              companyEmail: "support@genxdigitizing.com",
              companyWebsite: "genxdigitizing.com",
            };

            const pdfBuffer = await generateInvoicePDF(pdfData);

            // Upload to storage
            let pdfUrl: string | null = null;
            try {
              const { error: uploadErr } = await supabase.storage
                .from("invoices")
                .upload(`${invoiceId}.pdf`, pdfBuffer, {
                  contentType: "application/pdf",
                  upsert: true,
                });
              if (!uploadErr) {
                const { data: urlData } = supabase.storage
                  .from("invoices")
                  .getPublicUrl(`${invoiceId}.pdf`);
                pdfUrl = urlData?.publicUrl ?? null;
                if (pdfUrl) {
                  await supabase.from("invoices").update({ pdf_url: pdfUrl }).eq("id", invoiceId);
                }
              }
            } catch {
              /* non-fatal */
            }

            // Send payment confirmation with PDF attached
            emailPaymentConfirmed({
              to: clientEmail,
              clientName: clientUser?.full_name ?? "Client",
              orderNumber: o?.order_number ?? invoice.order_id,
              invoiceNumber: invoice.invoice_number,
              amount: Number(invoice.amount),
              currency: "USD",
              payoneerRef: "manual-payment",
              pdfUrl: pdfUrl ?? undefined,
              pdfAttachment: {
                filename: `invoice-${invoice.invoice_number}.pdf`,
                content: pdfBuffer,
              },
            }).catch(console.error);

            // Notify admins via email. `admins` was referenced here but never
            // defined anywhere in this file — the ReferenceError was swallowed by
            // the catch below, so this alert silently never sent.
            const { data: admins } = await supabase
              .from("users")
              .select("email")
              .eq("role", "admin")
              .eq("is_active", true);
            const adminEmails = admins?.map((a: any) => a.email).filter(Boolean) ?? [];
            if (adminEmails.length > 0) {
              emailNewOrderAlert({
                to: adminEmails,
                orderNumber: o?.order_number ?? invoice.order_id,
                clientName: o?.clients?.company_name ?? clientUser?.full_name ?? "Client",
                serviceName: o?.service_tiers?.label ?? "Order",
                price: Number(invoice.amount),
                turnaround: o?.turnaround ?? "standard",
              }).catch(console.error);
            }
          }
        } catch (emailErr) {
          console.error("[invoice-status] Email/PDF failed:", emailErr);
          // Non-fatal
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("[invoice-status] Error:", err);
    return NextResponse.json({ error: err.message ?? "Internal server error" }, { status: 500 });
  }
}
