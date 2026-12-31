// @ts-nocheck
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { Topbar } from "@/components/portals/Topbar";
import { AdminClientsClient } from "./ClientsClient";

export const dynamic = "force-dynamic";

export default async function AdminClientsPage({ searchParams }) {
  const { client } = await searchParams;
  const supabase = createClient();
  const user = await getAdminUser();

  const { data: clients } = await supabase
    .from("clients")
    .select(
      `
      id, company_name, country, phone, tier, ltv, credit_balance, joined_at,
      users ( id, email, full_name, avatar_url, is_active, last_sign_in )
    `
    )
    .order("ltv", { ascending: false });

  // Order counts per client
  const { data: orderCounts } = await supabase.from("orders").select("client_id");

  const countMap: Record<string, number> = {};
  for (const o of orderCounts ?? []) {
    countMap[o.client_id] = (countMap[o.client_id] ?? 0) + 1;
  }

  // public.users.last_sign_in is never written; Supabase Auth keeps the real
  // value on auth.users. Read it with the service role (this page is admin-only).
  const lastSignIn: Record<string, string> = {};
  if (user.role === "admin") {
    try {
      const admin = createAdminClient();
      for (let page = 1; page <= 20; page++) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw error;
        for (const u of data.users) if (u.last_sign_in_at) lastSignIn[u.id] = u.last_sign_in_at;
        if (data.users.length < 1000) break;
      }
    } catch (err) {
      console.error("[admin/clients] listUsers:", (err as Error).message);
    }
  }

  const enriched = ((clients ?? []) as any[]).map((c) => ({
    ...c,
    users: c.users
      ? { ...c.users, last_sign_in: lastSignIn[c.users.id] ?? c.users.last_sign_in ?? null }
      : c.users,
    order_count: countMap[c.id] ?? 0,
  }));

  return (
    <>
      <Topbar
        title="Client Management"
        subtitle={`${enriched.length} registered clients`}
        user={user}
      />
      <AdminClientsClient clients={enriched} openId={client} />
    </>
  );
}
