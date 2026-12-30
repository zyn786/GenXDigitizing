// @ts-nocheck
export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { normalisePhone } from "@/lib/channels";
import { isMissingColumn } from "@/lib/db-errors";

/** The signed-in customer's own WhatsApp update setting. */
async function currentUserId() {
  const {
    data: { user },
  } = await createClient().auth.getUser();
  return user?.id ?? null;
}

const NOT_READY = { available: false, optedIn: false, number: "" };

export async function GET() {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // The switch would be a false promise while nothing can be sent.
  if (!process.env.WHATSAPP_CUSTOMER_TEMPLATE) return NextResponse.json(NOT_READY);

  const { data, error } = await createAdminClient()
    .from("clients")
    .select("whatsapp_number, whatsapp_opt_in_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error && !isMissingColumn(error)) {
    console.error("[client/whatsapp] read failed:", error.message);
    return NextResponse.json({ error: "Could not load this setting" }, { status: 500 });
  }
  if (error || !data) return NextResponse.json(NOT_READY);
  return NextResponse.json({
    available: true,
    optedIn: !!data.whatsapp_opt_in_at,
    number: data.whatsapp_number ? `+${data.whatsapp_number}` : "",
  });
}

export async function POST(req: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  let update;
  if (body.optIn === true) {
    const number = normalisePhone(typeof body.number === "string" ? body.number : "");
    // Without a country code the message could reach a stranger.
    if (!number || !/^\s*(\+|00)/.test(body.number)) {
      return NextResponse.json(
        { error: "Enter your number with its country code, like +1 830 210 2135" },
        { status: 400 }
      );
    }
    update = { whatsapp_number: number, whatsapp_opt_in_at: new Date().toISOString() };
  } else {
    update = { whatsapp_number: null, whatsapp_opt_in_at: null };
  }

  const { data, error } = await createAdminClient()
    .from("clients")
    .update(update)
    .eq("user_id", userId)
    .select("id");

  if (error || !data?.length) {
    if (error) console.error("[client/whatsapp] save failed:", error.message);
    return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
