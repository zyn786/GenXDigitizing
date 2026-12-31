// @ts-nocheck
import { emailFilesReady } from "@/lib/email";
import { decodePayment } from "@/lib/payments/method";
import { buildInvoicePdf, loadInvoice } from "@/lib/pdf/invoice-data";
import type { SendResult } from "./send";

/**
 * Tell the customer their files are ready, with the invoice or receipt attached.
 *
 * Sent when a finished order is released and, if it was not paid by then, once
 * more when the payment is recorded. Never throws.
 */
export async function sendFilesReady(
  db: any,
  invoiceId: string,
  { revised = false } = {}
): Promise<SendResult> {
  try {
    const inv = await loadInvoice(db, invoiceId);
    const person = inv?.clients?.users;
    if (!person?.email || !inv.orders) {
      return { success: false, error: new Error("No order or email address for this invoice") };
    }
    const amount = Number(inv.amount);
    const payment = decodePayment(inv.payoneer_ref);
    const pdf =
      amount > 0
        ? await buildInvoicePdf(db, invoiceId).catch((e) => {
            console.error("[files-ready] PDF failed, sending the email without it:", e);
            return null;
          })
        : null;

    return await emailFilesReady({
      to: person.email,
      clientName: person.full_name,
      orderNumber: inv.orders.order_number,
      designName: inv.orders.design_name,
      revised,
      invoice:
        amount > 0
          ? {
              id: inv.id,
              number: inv.invoice_number,
              amount,
              currency: inv.currency ?? "USD",
              paid: inv.status === "paid",
              payment: payment
                ? [payment.label, payment.reference].filter(Boolean).join(" ")
                : null,
            }
          : null,
      pdf: pdf?.buffer,
    });
  } catch (error) {
    console.error("[files-ready] not sent for invoice", invoiceId, error);
    return { success: false, error };
  }
}
