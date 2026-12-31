// @ts-nocheck
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { readSignedIn } from "@/lib/supabase/signed-in";
import type { UserRole } from "@/types";

export interface SimpleUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole | string;
  avatar_url?: string | null;
  client_id?: string;
  designer_id?: string;
}

/**
 * The signed-in user, their profile and their client or designer id. The
 * portal frame and the page inside it both need this, and share one read for
 * each request.
 */
export const loadSignedIn = cache(async () => {
  const supabase = createClient();
  const { user, profile } = await readSignedIn(
    supabase,
    "id, email, full_name, role, avatar_url, is_active"
  );
  const own = async (table: "clients" | "designers") =>
    (await supabase.from(table).select("id").eq("user_id", user.id).single()).data?.id;
  return {
    user,
    profile,
    client_id: profile?.role === "client" ? await own("clients") : undefined,
    designer_id: profile?.role === "designer" ? await own("designers") : undefined,
  };
});

/**
 * Fetches the current user's profile from public.users.
 * Redirects to /login if not authenticated or profile is missing.
 * Works for ALL roles — admin, crm, client, designer.
 */
export async function getAdminUser(): Promise<SimpleUser> {
  let signedIn = null;
  try {
    signedIn = await loadSignedIn();
  } catch {
    // stale / invalid session — redirect to login
  }

  if (!signedIn?.user) redirect("/login");
  const { profile: p, client_id, designer_id } = signedIn;
  if (!p) redirect("/login?error=profile_missing");

  return {
    id: p.id,
    email: p.email,
    full_name: p.full_name ?? "",
    role: p.role,
    avatar_url: p.avatar_url ?? null,
    client_id,
    designer_id,
  };
}
