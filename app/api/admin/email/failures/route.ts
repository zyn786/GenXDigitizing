import { NextRequest, NextResponse } from "next/server";
import { requireApiRole, ADMIN_ONLY } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/server";

/** Mark a failed email as dealt with: `{ id }`. */
export async function POST(req: NextRequest) {
  const denied = await requireApiRole(ADMIN_ONLY);
  if (denied) return denied;

  const { id } = await req.json().catch(() => ({}) as { id?: string });
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const { error } = await (createAdminClient() as any)
    .from("email_failures")
    .update({ resolved: true })
    .eq("id", id);
  if (error) {
    console.error("[admin/email/failures]", error.message);
    return NextResponse.json({ error: "Could not update it" }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
