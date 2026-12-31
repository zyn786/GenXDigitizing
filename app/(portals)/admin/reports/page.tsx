// @ts-nocheck
import { createClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { Topbar } from "@/components/portals/Topbar";
import { AdminReportsUI } from "./ReportsUI";
import { buildFunnelReport } from "@/lib/analytics";
import { buildSalesReport, reportStart } from "@/lib/sales-report";
import { getDesignerRevisionRates, getDesignerTurnaroundHours } from "@/lib/supabase/admin-queries";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const supabase = createClient();
  const user = await getAdminUser();
  const now = new Date();
  const since = reportStart(now).toISOString();

  const [invoices, orders, designers, events, turnaround, revisionRates] = await Promise.all([
    supabase
      .from("invoices")
      .select(
        "amount, paid_at, client_id, clients(company_name, tier, users(full_name, email)), orders(service_tiers(label))"
      )
      .eq("status", "paid")
      .gte("paid_at", since)
      .order("paid_at", { ascending: false })
      .limit(5000),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since)
      .not("status", "in", "(cancelled,refunded)"),
    supabase
      .from("designers")
      .select("id, avg_rating, avg_turnaround_h, completed_orders, revision_rate, users(full_name)")
      .order("completed_orders", { ascending: false })
      .limit(8),
    // The lead event log (migration 052) is what makes the funnel countable.
    supabase
      .from("lead_events")
      .select("lead_id, type, from_stage, to_stage, created_at")
      .order("created_at", { ascending: false })
      .limit(5000),
    getDesignerTurnaroundHours(supabase),
    getDesignerRevisionRates(supabase),
  ]);
  for (const [name, res] of Object.entries({ invoices, orders, designers, events })) {
    if (res.error) console.error(`[reports] ${name}:`, res.error.message);
  }

  return (
    <>
      <Topbar title="Reports" subtitle="Last 12 months" user={user} />
      <AdminReportsUI
        sales={invoices.error ? null : buildSalesReport(invoices.data ?? [], now)}
        orders={orders.error ? null : (orders.count ?? 0)}
        funnel={events.error ? null : buildFunnelReport(events.data ?? [])}
        designers={(designers.data ?? []).map((d) => ({
          id: d.id,
          name: d.users?.full_name ?? "—",
          done: d.completed_orders ?? 0,
          hours: Number(turnaround[d.id] ?? d.avg_turnaround_h ?? 0),
          sentBack: Number(revisionRates[d.id] ?? d.revision_rate ?? 0),
          rating: Number(d.avg_rating ?? 0),
        }))}
      />
    </>
  );
}
