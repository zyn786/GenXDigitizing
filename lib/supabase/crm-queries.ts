// @ts-nocheck
import { createClient } from "@/lib/supabase/server";

export async function getCRMContacts() {
  const supabase = createClient();
  const { data } = await supabase
    .from("clients")
    .select(
      `
      id, company_name, country, phone, tier, ltv, credit_balance,
      joined_at,
      users ( id, full_name, email, is_active ),
      orders ( count ),
      last_order:orders ( created_at )
    `
    )
    .order("ltv", { ascending: false })
    // users.last_sign_in is never written, so "Last active" was always blank.
    // The newest order date is what the sales team actually needs.
    .order("created_at", { referencedTable: "last_order", ascending: false })
    .limit(1, { referencedTable: "last_order" });
  return data ?? [];
}

export async function getCRMLeads() {
  const supabase = createClient();

  // NOTE: this function used to run a service-role "auto-lost" sweep on every
  // render — any lead in ('lead','contacted') untouched for 3 days was flipped
  // to `lost`. That destroyed live leads (a Friday-night enquiry was dead by
  // Monday) and made a GET mutate data behind RLS. Removed. Staleness is a
  // display concern: compute it at render time and show a badge, never write.

  const { data, error } = await supabase
    .from("crm_leads")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    console.error("[getCRMLeads]", error.message);
    return [];
  }
  return data ?? [];
}

export async function getCRMStats() {
  const supabase = createClient();
  const [
    { count: totalClients },
    { count: activeClients },
    { count: totalLeads },
    { data: revenueData },
  ] = await Promise.all([
    supabase.from("clients").select("*", { count: "exact", head: true }),
    supabase
      .from("clients")
      .select("id, users!inner(is_active)", { count: "exact", head: true })
      .eq("users.is_active", true),
    supabase.from("crm_leads").select("*", { count: "exact", head: true }),
    supabase.from("invoices").select("amount").eq("status", "paid"),
  ]);

  const totalRevenue = (revenueData ?? []).reduce((s: number, i: any) => s + Number(i.amount), 0);

  return {
    totalClients: totalClients ?? 0,
    activeClients: activeClients ?? 0,
    totalLeads: totalLeads ?? 0,
    totalRevenue,
  };
}

export async function getCRMReviews() {
  const supabase = createClient();
  const { data } = await supabase
    .from("reviews")
    .select(
      `
      id, stars, text, is_published, created_at,
      clients ( company_name, users ( full_name ) ),
      orders ( order_number, service_tiers ( label ) )
    `
    )
    .order("created_at", { ascending: false });
  return data ?? [];
}

