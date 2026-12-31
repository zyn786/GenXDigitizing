// @ts-nocheck
/**
 * Send subscription emails server-side (Resend key never touches the browser).
 * Auth: middleware.ts enforces admin role for all /api/admin/* routes.
 *
 * Body: { kind: "payment_link", email, planLabel, price, designs, link }
 *    or { kind: "approved", email, planLabel, price, designs, link?, features?, invoiceNumber? }
 */
import { NextRequest, NextResponse } from "next/server";
import { requireApiRole, ADMIN_ONLY } from "@/lib/api-auth";
import { emailPaymentLinkSent, emailSubscriptionApproved } from "@/lib/email/subscription";

/** Say so when the email did not go, instead of always answering "success". */
const reply = (r: { success: boolean }) =>
  r.success
    ? NextResponse.json({ success: true })
    : NextResponse.json({ error: "The email could not be sent" }, { status: 502 });

export async function POST(req: NextRequest) {
  const denied = await requireApiRole(ADMIN_ONLY);
  if (denied) return denied;

  try {
    const body = await req.json();
    const { kind } = body;

    if (kind === "payment_link") {
      const { email, planLabel, price, designs, link } = body;
      if (!email || !planLabel || !link) {
        return NextResponse.json({ error: "email, planLabel and link required" }, { status: 400 });
      }
      return reply(
        await emailPaymentLinkSent(email, planLabel, Number(price) || 0, Number(designs) || 0, link)
      );
    }

    if (kind === "approved") {
      const { email, planLabel, price, designs, features, invoiceNumber } = body;
      if (!email || !planLabel) {
        return NextResponse.json({ error: "email and planLabel required" }, { status: 400 });
      }
      return reply(
        await emailSubscriptionApproved(
          email,
          planLabel,
          Number(price) || 0,
          Number(designs) || 0,
          invoiceNumber || undefined,
          features
        )
      );
    }

    return NextResponse.json({ error: "Unknown kind: " + kind }, { status: 400 });
  } catch (err: any) {
    console.error("[subscriptions/email]", err);
    return NextResponse.json({ error: err?.message ?? "Email send failed" }, { status: 500 });
  }
}
