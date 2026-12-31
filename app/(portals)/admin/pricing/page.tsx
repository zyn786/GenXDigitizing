// @ts-nocheck
import { createClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { Topbar } from "@/components/portals/Topbar";
import { AdminPricingUI } from "./PricingUI";

export const dynamic = "force-dynamic";

export default async function AdminPricingPage() {
  const supabase = createClient();
  const user = await getAdminUser();

  const { data: tiers } = await supabase.from("service_tiers").select("*").order("sort_order");

  return (
    <>
      <Topbar title="Pricing" subtitle="What each design costs on the site" user={user} />
      <AdminPricingUI tiers={tiers ?? []} />
    </>
  );
}
