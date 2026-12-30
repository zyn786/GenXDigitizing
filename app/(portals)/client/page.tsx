// @ts-nocheck
export const dynamic = "force-dynamic";

import Link from "next/link";
import { Glyph } from "@/components/ui/Glyph";
import { getAdminUser } from "@/lib/supabase/get-user";
import { getClientDashboard, getServiceTiers } from "@/lib/supabase/client-queries";
import { Topbar } from "@/components/portals/Topbar";
import { ClientDashboard } from "./ClientDashboard";

export default async function ClientDashPage() {
  const user = await getAdminUser();
  const clientId = user.client_id;

  if (!clientId) {
    // Staff opening the customer portal have no client record; customers
    // should never see setup instructions (this used to say "Run the fix SQL
    // in Supabase").
    const isStaff = user.role !== "client";
    return (
      <>
        <Topbar title="Dashboard" user={user} />
        <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#2563EB]/10 text-xl text-[#2563EB]">
            <Glyph e="⚠️" />
          </span>
          <p className="font-syne text-base font-bold" style={{ color: "var(--txt)" }}>
            {isStaff ? "This is the customer portal" : "We couldn't load your account"}
          </p>
          <p className="max-w-sm text-sm" style={{ color: "var(--txt3)" }}>
            {isStaff
              ? "Your staff account has no customer profile, so there is nothing to show here."
              : "Your customer profile isn't set up yet. Message us and we'll fix it right away."}
          </p>
          <Link
            href={
              isStaff
                ? `/${user.role === "crm" ? "crm" : user.role === "designer" ? "designer" : "admin"}`
                : "/contact"
            }
            className="mt-1 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white no-underline hover:bg-[#1D4ED8]"
          >
            {isStaff ? "Back to your portal" : "Contact support"}
          </Link>
        </div>
      </>
    );
  }

  const [data, tiers] = await Promise.all([getClientDashboard(clientId), getServiceTiers()]);

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <>
      <Topbar title="Dashboard" subtitle={today} user={user} />
      <ClientDashboard user={user} tiers={tiers} {...data} />
    </>
  );
}
