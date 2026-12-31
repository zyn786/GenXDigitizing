// @ts-nocheck
/**
 * Loads one invoice and turns it into the PDF. Shared by the download route
 * and the payment receipt, which used to build this by hand in three places
 * and disagreed: a plan or credit-pack invoice printed as a "Digitizing
 * Service" in DST format.
 */
import { decodePayment } from "@/lib/payments/method";
import { paymentOptions } from "@/lib/payments/options";
import { generateInvoicePDF, type InvoiceData } from "./invoice";

const SELECT = `
  id, invoice_number, amount, currency, status, notes, payoneer_ref, created_at, due_at, paid_at, order_id,
  orders ( id, order_number, design_name, turnaround, output_format, additional_formats, service_tiers ( label, size_desc ) ),
  clients ( id, company_name, country, users ( id, full_name, email ) )
`;

const TURNAROUND = {
  standard: "Standard, 24 hours",
  rush: "Rush, 6 hours",
  urgent: "Urgent, 3 hours",
};

/** What the customer is paying for, in words. */
export function describeInvoice(inv: any): { title: string; details: string[] } {
  const o = inv.orders;
  if (o) {
    const formats = [o.output_format, ...(o.additional_formats ?? [])].filter(Boolean);
    return {
      title: [o.service_tiers?.label ?? "Digitizing", o.design_name].filter(Boolean).join(": "),
      details: [
        o.service_tiers?.size_desc,
        TURNAROUND[o.turnaround],
        formats.length ? `Formats: ${[...new Set(formats)].join(", ")}` : null,
      ].filter(Boolean),
    };
  }
  const first = String(inv.notes ?? "").split("\n")[0];
  const credits = /^Extra credits:\s*(\d+)/i.exec(first);
  if (credits) return { title: `${credits[1]} design credits`, details: ["One-time pack"] };
  const plan = /^Subscription( renewal)?:\s*(\w+) plan \((\d+) designs/i.exec(first);
  if (plan) {
    const name = plan[2].replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      title: `${name} plan${plan[1] ? " renewal" : ""}`,
      details: [`${plan[3]} designs a month`, "Billed monthly"],
    };
  }
  return { title: "Digitizing services", details: [] };
}

export async function loadInvoice(db: any, invoiceId: string) {
  const { data, error } = await db
    .from("invoices")
    .select(SELECT)
    .eq("id", invoiceId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function toInvoiceData(db: any, inv: any): Promise<InvoiceData> {
  const person = inv.clients?.users;
  const item = describeInvoice(inv);
  const options = await paymentOptions(db);
  const app = (process.env.NEXT_PUBLIC_APP_URL ?? "https://www.genxdigitizing.com").replace(
    /\/$/,
    ""
  );
  return {
    invoiceNumber: inv.invoice_number,
    orderNumber: inv.orders?.order_number ?? "",
    issuedAt: inv.created_at,
    dueAt: inv.due_at ?? inv.created_at,
    paidAt: inv.paid_at ?? undefined,
    status: inv.status,
    clientName: person?.full_name ?? "",
    clientEmail: person?.email ?? "",
    clientCompany: inv.clients?.company_name ?? "",
    clientCountry: inv.clients?.country ?? "",
    itemTitle: item.title,
    itemDetails: item.details,
    amount: Number(inv.amount),
    currency: inv.currency ?? "USD",
    payment: decodePayment(inv.payoneer_ref),
    payUrl: `${app}/client/invoices?pay=${inv.id}`,
    acceptsPayPal: options.paypal || Boolean(options.paypalLink),
    manualDetails: options.manual,
    companyName: process.env.COMPANY_NAME ?? "GenX Digitizing",
    companyEmail: process.env.COMPANY_EMAIL ?? "support@genxdigitizing.com",
    companyWebsite: process.env.COMPANY_WEBSITE ?? "genxdigitizing.com",
  };
}

export async function buildInvoicePdf(db: any, invoiceId: string) {
  const inv = await loadInvoice(db, invoiceId);
  if (!inv) throw new Error("Invoice not found");
  return { buffer: await generateInvoicePDF(await toInvoiceData(db, inv)), invoice: inv };
}
