// @ts-nocheck
export const dynamic = "force-dynamic";

import { createClient } from "@/lib/supabase/server";
import { getAdminStats } from "@/lib/supabase/admin-queries";
import { getLeadSummary } from "@/lib/supabase/crm-queries";
import { getAttentionReport } from "@/lib/supabase/attention";
import { getAdminUser } from "@/lib/supabase/get-user";
import { Topbar } from "@/components/portals/Topbar";
import { AdminDashClient } from "./DashboardClient";

export default async function AdminDashboard() {
  const [user, stats, leads, attention] = await Promise.all([
    getAdminUser(),
    getAdminStats(),
    getLeadSummary(),
    // Reads only. Never let a failure here take the whole dashboard down — an
    // admin who cannot see revenue because the attention query broke is worse
    // off than one who sees revenue and a note that attention is unavailable.
    getAttentionReport().catch((err) => {
      console.error("[admin] attention report failed:", err);
      return {
        counts: {
          newLeadsToday: 0,
          unansweredLeads: 0,
          quotesAwaitingReply: 0,
          followUpsDue: 0,
          ordersAtRisk: 0,
          deliveredToday: 0,
        },
        alerts: [],
        winBack: [],
        degraded: err instanceof Error ? err.message : "unavailable",
      };
    }),
  ]);

  const supabase = createClient();

  const { data: recentOrders } = await supabase
    .from("orders")
    .select(
      `
      id, order_number, status, price, turnaround, stitch_count, output_format, created_at,
      clients ( company_name, tier, users ( full_name ) ),
      designers ( users ( full_name ) ),
      service_tiers ( label, category )
    `
    )
    .order("created_at", { ascending: false })
    .limit(6);

  return (
    <>
      <Topbar
        title="Dashboard"
        subtitle={new Date().toLocaleDateString("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
        })}
        user={user}
      />
      <AdminDashClient
        stats={stats}
        leads={leads}
        recentOrders={recentOrders ?? []}
        attention={attention}
      />
    </>
  );
}
