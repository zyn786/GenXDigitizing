// @ts-nocheck
export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminUser } from "@/lib/supabase/get-user";
import { getClientPlans } from "@/lib/supabase/client-queries";
import { Topbar } from "@/components/portals/Topbar";
import { SubscribePlans } from "./SubscribePlans";

export const metadata: Metadata = {
  title: "Subscription Plans | genxdigitizing",
  description:
    "Choose a monthly digitizing plan. Fixed pricing, priority turnaround, dedicated support.",
};

export default async function ClientSubscribePage() {
  const user = await getAdminUser();
  if (!user.client_id) redirect("/client");
  const plans = await getClientPlans(user.client_id);

  return (
    <>
      <Topbar
        title="Plans & Billing"
        subtitle="Manage your subscription, credits, and billing"
        user={user}
      />
      <SubscribePlans {...plans} />
    </>
  );
}
