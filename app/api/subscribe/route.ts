// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    // Rate limit: 5 subscriptions per IP per 15 minutes
    if (!checkRateLimit("subscribe", clientIp(req.headers), 5)) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        { status: 429 }
      );
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Valid email required" }, { status: 400 });
    }
    const email = body?.email;
    const source = typeof body?.source === "string" ? body.source.slice(0, 40) : undefined;

    // A non-string email used to throw (500); any length was stored.
    if (
      typeof email !== "string" ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      return NextResponse.json({ error: "Valid email required" }, { status: 400 });
    }

    // Log subscription (DB table may not exist yet — graceful fallback)
    try {
      const { createAdminClient } = await import("@/lib/supabase/server");
      const supabase = createAdminClient();
      const { error } = await supabase.from("subscribers").upsert(
        {
          email: email.toLowerCase().trim(),
          source: source || "website",
          subscribed_at: new Date().toISOString(),
        },
        { onConflict: "email" }
      );
      if (error && error.code !== "23505") {
        console.log("[subscribe] DB insert failed (non-critical):", error.message);
      }
    } catch (dbErr: any) {
      console.log("[subscribe] DB unavailable, email logged:", email.toLowerCase().trim());
    }

    console.log(
      "[subscribe] New subscriber:",
      email.toLowerCase().trim(),
      "| source:",
      source || "website"
    );
    return NextResponse.json({ success: true, message: "Subscribed" });
  } catch (err) {
    console.error("[subscribe] Fatal error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
