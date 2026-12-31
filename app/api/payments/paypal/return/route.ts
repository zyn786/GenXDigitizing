// @ts-nocheck
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { completePayPalOrder } from "@/lib/payments/settle";

/**
 * PayPal sends the customer here after they approve. The URL proves nothing:
 * the order is read back from PayPal and checked against our invoice first.
 */
export async function GET(req: NextRequest) {
  const app = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
  const orderId = req.nextUrl.searchParams.get("token") ?? "";
  let outcome = "failed";
  if (/^[A-Z0-9]{10,40}$/i.test(orderId)) {
    try {
      outcome = await completePayPalOrder(createAdminClient(), orderId);
    } catch (e) {
      console.error("[paypal/return]", e);
      // We cannot tell whether money moved, so do not invite a second payment.
      outcome = e?.issue === "INSTRUMENT_DECLINED" ? "failed" : "pending";
    }
  }
  return NextResponse.redirect(`${app}/client/invoices?payment=${outcome}`, 303);
}
