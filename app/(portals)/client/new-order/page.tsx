// @ts-nocheck
export const dynamic = "force-dynamic";

import { getAdminUser } from "@/lib/supabase/get-user";
import { getServiceTiers } from "@/lib/supabase/client-queries";
import { createClient } from "@/lib/supabase/server";
import { loadPlanPrices } from "@/lib/plan-prices";
import { Topbar } from "@/components/portals/Topbar";
import { NewOrderWizard } from "./NewOrderWizard";
import { redirect } from "next/navigation";

export default async function NewOrderPage() {
  const user = await getAdminUser();
  if (!user.client_id) {
    redirect("/client?error=no_profile");
  }

  // The newest active plan pays for the order, as in the order API.
  const supabase = createClient();
  const [tiers, subs, client, planPrices] = await Promise.all([
    getServiceTiers(),
    supabase
      .from("client_subscriptions")
      .select("*")
      .eq("client_id", user.client_id)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1),
    supabase.from("clients").select("credit_balance").eq("id", user.client_id).single(),
    loadPlanPrices(supabase).catch((e) => {
      console.error("[new-order]", e);
      return null;
    }),
  ]);
  if (subs.error) console.error("[new-order] plan:", subs.error.message);

  return (
    <>
      <Topbar title="New Order" subtitle="Choose a size, add your artwork" user={user} />
      <NewOrderWizard
        tiers={tiers}
        subscription={subs.data?.[0] ?? null}
        creditBalance={client.data?.credit_balance ?? 0}
        planPrices={planPrices}
      />
    </>
  );
}
