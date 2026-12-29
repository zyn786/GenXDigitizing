export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * POST /api/admin/email/bodies — full bodies for messages the email panel has
 * opened.
 *
 * The panel's page used to inline every body (HTML included) for 50 sent mails
 * and every message of up to 100 conversations, ~2 MB of HTML per visit. It now
 * ships a plain-text excerpt and asks for the full body here on open.
 *
 * Body: { in?: string[], out?: string[] } — received_emails / sent_emails ids.
 * Admin only: reads go through the service-role client, like the page itself.
 */
const MAX_IDS = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ids(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string" && UUID.test(x)).slice(0, MAX_IDS);
}

export async function POST(req: NextRequest) {
  const user = await getAdminUser().catch(() => null);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let payload: { in?: unknown; out?: unknown };
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const inIds = ids(payload.in);
  const outIds = ids(payload.out);
  const supabase = createAdminClient();

  const [inbound, outbound] = await Promise.all([
    inIds.length
      ? supabase.from("received_emails").select("id, body_html, body_text").in("id", inIds)
      : Promise.resolve({ data: [], error: null }),
    outIds.length
      ? supabase.from("sent_emails").select("id, body").in("id", outIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (inbound.error || outbound.error) {
    console.error("[email-bodies]", inbound.error?.message || outbound.error?.message);
    return NextResponse.json({ error: "Could not load message bodies" }, { status: 500 });
  }

  const result: { in: Record<string, unknown>; out: Record<string, unknown> } = { in: {}, out: {} };
  // These tables are not in the generated Database types, so the rows come back
  // untyped; give them their real shape.
  type InRow = { id: string; body_html: string | null; body_text: string | null };
  type OutRow = { id: string; body: string | null };
  for (const r of (inbound.data ?? []) as unknown as InRow[]) {
    result.in[r.id] = { body_html: r.body_html, body_text: r.body_text };
  }
  for (const r of (outbound.data ?? []) as unknown as OutRow[]) {
    result.out[r.id] = { body: r.body };
  }
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
