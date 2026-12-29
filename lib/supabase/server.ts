// @ts-nocheck
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/supabase";

function getEnv(): { url: string; anonKey: string; serviceKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  // During build on Vercel, env vars may not be set yet.
  // Return placeholder values to prevent build crash.
  // At runtime, actual env vars from Vercel dashboard will be used.
  if (!url || !anonKey) {
    // Build-time only, on any host (Vercel, Amplify, CI): `next build` sets NEXT_PHASE.
    if (process.env.NEXT_PHASE === "phase-production-build") {
      // Build-time on Vercel without env vars — use placeholders
      // Set real values in Vercel dashboard to replace these at runtime
      return {
        url: "https://placeholder.supabase.co",
        anonKey: "placeholder",
        serviceKey: serviceKey || "placeholder",
      };
    }
  }

  if (!url || !anonKey) {
    throw new Error(
      "@supabase/ssr: Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. " +
        "Set them in your Vercel project dashboard or .env.local file."
    );
  }

  return { url, anonKey, serviceKey: serviceKey || "" };
}

/**
 * Standard server client — respects RLS via the user's session cookie.
 */
export function createClient() {
  const { url, anonKey } = getEnv();
  // Next 15 made cookies() async. Reading it synchronously (the old
  // UnsafeUnwrappedCookies cast) logged "cookies() should be awaited" on every
  // request, and Next 16 removes the sync path. @supabase/ssr accepts async
  // cookie methods, so the store is awaited inside them and createClient()
  // stays synchronous for its ~100 callers. cookies() is called here, during
  // the request, and only its promise is kept.
  const cookieStore = cookies();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      async getAll() {
        return (await cookieStore).getAll();
      },
      async setAll(cookiesToSet) {
        try {
          const store = await cookieStore;
          cookiesToSet.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server Components cannot set cookies; middleware refreshes the session.
        }
      },
    },
  });
}

/**
 * Admin/service-role client — bypasses ALL Row Level Security.
 * NEVER expose this to the browser.
 */
export function createAdminClient() {
  const { url, serviceKey } = getEnv();

  // Service-role client bypasses RLS entirely.
  // Must NOT attach user auth cookies — if a user JWT is present,
  // RLS evaluates against that user instead of the service role.
  return createServerClient<Database>(url, serviceKey, {
    cookies: {
      getAll() {
        return [];
      },
      setAll() {},
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
