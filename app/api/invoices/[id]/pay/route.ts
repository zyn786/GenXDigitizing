// @ts-nocheck
export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { createPayPalOrder, isPayPalConfigured } from "@/lib/payments/paypal";
import { describeInvoice, loadInvoice } from "@/lib/pdf/invoice-data";
import { checkRateLimit } from "@/lib/rate-limit";

/** Start a PayPal checkout for the signed-in customer's own unpaid invoice. */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const {
    data: { user },
  } = await createClient().auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!isPayPalConfigured()) {
    return NextResponse.json({ error: "PayPal is not available right now." }, { status: 503 });
  }
  if (!checkRateLimit("paypal-start", user.id, 20, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a few minutes." },
      { status: 429 }
    );
  }

  try {
    const inv = await loadInvoice(createAdminClient(), id);
    if (!inv || inv.clients?.users?.id !== user.id) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    if (inv.status === "paid") {
      return NextResponse.json({ error: "This invoice is already paid." }, { status: 409 });
    }
    if (!["pending", "failed"].includes(inv.status) || !(Number(inv.amount) > 0)) {
      return NextResponse.json({ error: "This invoice cannot be paid." }, { status: 409 });
    }

    const app = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
    const url = await createPayPalOrder({
      invoiceId: inv.id,
      invoiceNumber: inv.invoice_number,
      description: describeInvoice(inv).title,
      amount: Number(inv.amount),
      currency: inv.currency ?? "USD",
      returnUrl: `${app}/api/payments/paypal/return`,
      cancelUrl: `${app}/client/invoices?payment=cancelled`,
    });
    return NextResponse.json({ url });
  } catch (e) {
    console.error("[invoice/pay]", e);
    return NextResponse.json(
      { error: "PayPal did not respond. Please try again." },
      { status: 502 }
    );
  }
}
