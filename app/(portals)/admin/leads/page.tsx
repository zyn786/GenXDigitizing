// @ts-nocheck
export const dynamic = "force-dynamic";

import { getAdminUser } from "@/lib/supabase/get-user";
import { getCRMLeads } from "@/lib/supabase/crm-queries";
import { Topbar } from "@/components/portals/Topbar";
import { LeadsUI } from "./LeadsUI";

export default async function AdminLeadsPage(props: { searchParams: Promise<{ lead?: string }> }) {
  const { lead } = await props.searchParams;
  const user = await getAdminUser();
  let leads: any[] = [];
  let fetchError = "";

  try {
    leads = await getCRMLeads();
  } catch (e: any) {
    fetchError = e.message || "Failed to load leads";
  }

  return (
    <>
      <Topbar
        title="Leads"
        subtitle={
          fetchError
            ? "Error loading leads"
            : `${leads.filter((l) => l.stage !== "won" && l.stage !== "lost").length} open, ${leads.filter((l) => l.stage === "won").length} won`
        }
        user={user}
      />
      <LeadsUI leads={leads} userId={user.id} fetchError={fetchError} openLeadId={lead} />
    </>
  );
}
