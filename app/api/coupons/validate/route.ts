import { NextResponse } from "next/server";
import { validateCoupon } from "@/lib/coupons";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    // Public and unauthenticated: without a limit, coupon codes could be
    // guessed by brute force. 20 tries per address per 15 minutes is plenty
    // for a person typing a code.
    if (!checkRateLimit("coupon-validate", clientIp(request.headers), 20)) {
      return NextResponse.json(
        { valid: false, error: "Too many attempts. Please try again in a few minutes." },
        { status: 429 }
      );
    }

    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ valid: false, error: "Invalid request" }, { status: 400 });
    }
    const { code, visitorId, fileCount = 0, email, orderTotal } = body ?? {};

    if (!code || typeof code !== "string" || code.length > 64) {
      return NextResponse.json({ valid: false, error: "Coupon code is required" }, { status: 400 });
    }

    if (!visitorId || typeof visitorId !== "string" || visitorId.length > 128) {
      return NextResponse.json({ valid: false, error: "Visitor ID is required" }, { status: 400 });
    }

    const result = await validateCoupon(code, {
      visitorId,
      fileCount: Number(fileCount) || 0,
      email: typeof email === "string" ? email.slice(0, 254) : undefined,
      orderTotal: orderTotal ? Number(orderTotal) : undefined,
    });

    // 200 even for an invalid code — the client shows the message.
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("[coupons/validate] Error:", error);
    return NextResponse.json(
      { valid: false, error: "Failed to validate coupon. Please try again." },
      { status: 500 }
    );
  }
}
