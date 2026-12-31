// @ts-nocheck
export const dynamic = "force-dynamic";

import { createClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { getAdminOrderById } from "@/lib/supabase/admin-queries";
import { loadOrderMessages } from "@/lib/supabase/order-messages";
import { Topbar } from "@/components/portals/Topbar";
import { AdminOrderDetail } from "./AdminOrderDetail";
import { RealtimeRefresher } from "@/components/RealtimeRefresher";
import { notFound } from "next/navigation";
import { clientName } from "@/lib/utils";

export default async function AdminOrderDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const supabase = createClient();
  const user = await getAdminUser();

  const [{ data: order }, { data: designers }, { data: editLogs }] = await Promise.all([
    getAdminOrderById(params.id),
    supabase
      .from("designers")
      .select("id, users(id, full_name)")
      .order("avg_rating", { ascending: false }),
    supabase
      .from("order_edit_log")
      .select(
        `
        id, order_id, field_name, old_value, new_value,
        changed_by, reviewed_by_admin, reviewed_by, reviewed_at, created_at,
        changer:changed_by ( full_name ),
        reviewer:reviewed_by ( full_name )
      `
      )
      .eq("order_id", params.id)
      .order("created_at", { ascending: false }),
  ]);

  if (!order) {
    notFound();
  }
  const messages = await loadOrderMessages(order.id, order.clients?.user_id);

  return (
    <>
      <Topbar
        title={order.order_number}
        subtitle={[order.service_tiers?.label, clientName(order.clients)]
          .filter(Boolean)
          .join(" · ")}
        user={user}
      />
      <AdminOrderDetail
        order={order}
        designers={designers ?? []}
        editLogs={editLogs ?? []}
        messages={messages}
      />
      <RealtimeRefresher
        configs={[
          { table: "orders", filter: `id=eq.${params.id}`, events: ["UPDATE"] },
          {
            table: "order_files",
            filter: `order_id=eq.${params.id}`,
            events: ["INSERT", "DELETE"],
          },
          { table: "invoices", filter: `order_id=eq.${params.id}`, events: ["UPDATE"] },
          { table: "messages", filter: `order_id=eq.${params.id}`, events: ["INSERT"] },
        ]}
      />
    </>
  );
}
