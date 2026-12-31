// @ts-nocheck
export const dynamic = "force-dynamic";

import { getAdminUser } from "@/lib/supabase/get-user";
import { getClientOrderById, getServiceTiers } from "@/lib/supabase/client-queries";
import { loadOrderMessages } from "@/lib/supabase/order-messages";
import { Topbar } from "@/components/portals/Topbar";
import { OrderDetail } from "./OrderDetail";
import { RealtimeRefresher } from "@/components/RealtimeRefresher";
import { redirect, notFound } from "next/navigation";

export default async function OrderDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const user = await getAdminUser();
  if (!user.client_id) {
    redirect("/client");
  }

  const order = await getClientOrderById(params.id, user.client_id);
  if (!order) {
    notFound();
  }

  // Offered once the work is delivered, never while the customer is waiting.
  const tiers = order.status === "delivered" ? await getServiceTiers() : [];

  const messages = await loadOrderMessages(params.id, user.id);

  return (
    <>
      <Topbar
        title="Order Detail"
        subtitle={`${order.order_number} · ${order.service_tiers?.label ?? ""}`}
        user={user}
      />
      <OrderDetail
        order={order}
        tiers={tiers ?? []}
        userId={user.id}
        clientId={user.client_id}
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
