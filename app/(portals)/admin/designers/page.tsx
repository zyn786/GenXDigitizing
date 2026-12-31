// @ts-nocheck
import { createClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { getDesignerRevisionRates, getDesignerTurnaroundHours } from "@/lib/supabase/admin-queries";
import { Topbar } from "@/components/portals/Topbar";
import { AdminDesignersClient } from "./DesignersClient";

export const dynamic = "force-dynamic";

export default async function AdminDesignersPage() {
  const supabase = createClient();
  const user = await getAdminUser();

  const { data: designers } = await supabase.from("designers").select(
    `
      id, avg_turnaround_h, revision_rate, specialties,
      users ( id, email, full_name, avatar_url, is_active, created_at )
    `
  );

  // Counted from the orders and reviews themselves. The stored avg_rating
  // starts at 5.0 and nothing updates it, so it is not a real rating.
  const [{ data: orders }, { data: reviews }] = await Promise.all([
    supabase
      .from("orders")
      .select("designer_id, status, sla_deadline")
      .not("designer_id", "is", null),
    supabase.from("reviews").select("stars, orders ( designer_id )"),
  ]);
  const work: Record<string, { active: number; late: number; done: number }> = {};
  for (const o of orders ?? []) {
    const w = (work[o.designer_id] ??= { active: 0, late: 0, done: 0 });
    if (o.status === "delivered") w.done++;
    if (!["assigned", "in_progress", "review", "revision", "approved"].includes(o.status)) continue;
    w.active++;
    // An approved file waits for us, not for the designer.
    if (o.status !== "approved" && o.sla_deadline && Date.parse(o.sla_deadline) < Date.now()) {
      w.late++;
    }
  }
  const stars: Record<string, number[]> = {};
  for (const r of reviews ?? []) {
    if (r.orders?.designer_id) (stars[r.orders.designer_id] ??= []).push(r.stars);
  }

  const [turnaround, revisionRates] = await Promise.all([
    getDesignerTurnaroundHours(supabase),
    getDesignerRevisionRates(supabase),
  ]);

  const enriched = ((designers ?? []) as any[]).map((d) => ({
    ...d,
    avg_turnaround_h: turnaround[d.id] ?? d.avg_turnaround_h,
    revision_rate: revisionRates[d.id] ?? d.revision_rate,
    active_orders: work[d.id]?.active ?? 0,
    late_orders: work[d.id]?.late ?? 0,
    completed_orders: work[d.id]?.done ?? 0,
    review_count: stars[d.id]?.length ?? 0,
    avg_rating: stars[d.id]
      ? stars[d.id].reduce((sum, n) => sum + n, 0) / stars[d.id].length
      : null,
  }));
  enriched.sort(
    (a, b) => b.active_orders - a.active_orders || b.completed_orders - a.completed_orders
  );

  return (
    <>
      <Topbar
        title="Designers"
        subtitle={`${enriched.length} ${enriched.length === 1 ? "person" : "people"}, ${enriched.reduce((n, d) => n + d.active_orders, 0)} open jobs`}
        user={user}
      />
      <AdminDesignersClient designers={enriched} />
    </>
  );
}
