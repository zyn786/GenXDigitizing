// @ts-nocheck
/**
 * Typed Supabase query helpers.
 * Import the relevant createClient (browser or server) before using.
 * These functions are pure data helpers — no React, no hooks.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";
import type { UserRole } from "@/types";

type DB = SupabaseClient<Database>;

// ── Auth ─────────────────────────────────────────────────────

export async function getCurrentUser(supabase: DB) {
  let user = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data.user;
  } catch {
    // stale / invalid session
  }
  if (!user) {
    return null;
  }

  const { data: profile } = await supabase.from("users").select("*").eq("id", user.id).single();

  return profile;
}

export async function getRecentOrdersForLiveToast(supabase: DB, since: string) {
  try {
    const { data } = await supabase
      .from("orders")
      .select(
        `
        id, created_at, status,
        clients ( users ( full_name ) ),
        service_tiers ( label )
      `
      )
      .not("status", "in", '("pending","draft","cancelled")')
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(10);
    return data ?? [];
  } catch {
    return []; // Silently fail for unauthenticated visitors
  }
}
