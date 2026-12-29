import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type ApiRole = "admin" | "crm" | "designer" | "client";

export const ADMIN_ONLY: readonly ApiRole[] = ["admin"];
export const ADMIN_OR_CRM: readonly ApiRole[] = ["admin", "crm"];

/**
 * Route-level authorization for API handlers.
 *
 * middleware.ts already gates /api/admin/* and /api/crm/*, but it must not be
 * the only check: these handlers use the service-role client, which bypasses
 * RLS, so a middleware bypass (e.g. CVE-2025-29927 on self-hosted Next.js, or a
 * future matcher change) would expose them completely. Call this first in every
 * handler that uses createAdminClient().
 *
 * Mirrors the middleware rules: signed in, profile present, account active,
 * role in the allowed list.
 *
 * @returns null when the caller is allowed, otherwise the response to return.
 */
export async function requireApiRole(roles: readonly ApiRole[]): Promise<NextResponse | null> {
  const supabase = createClient();

  let userId: string | null = null;
  try {
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    // Invalid or expired session cookie: treat as signed out.
  }
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("users")
    .select("role, is_active")
    .eq("id", userId)
    .single();

  const role = (profile as { role?: string } | null)?.role as ApiRole | undefined;
  const isActive = (profile as { is_active?: boolean } | null)?.is_active;

  if (!role || isActive === false || !roles.includes(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}
