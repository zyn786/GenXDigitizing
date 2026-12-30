// @ts-nocheck
import { createClient } from "@/lib/supabase/server";
import { summariseLeads } from "@/lib/lead-stages";

export async function getCRMLeads() {
  const supabase = createClient();

  // NOTE: this function used to run a service-role "auto-lost" sweep on every
  // render — any lead in ('lead','contacted') untouched for 3 days was flipped
  // to `lost`. That destroyed live leads (a Friday-night enquiry was dead by
  // Monday) and made a GET mutate data behind RLS. Removed. Staleness is a
  // display concern: compute it at render time and show a badge, never write.

  const { data, error } = await supabase
    .from("crm_leads")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    console.error("[getCRMLeads]", error.message);
    return [];
  }
  return data ?? [];
}

/** Counts for the admin dashboard; only the columns the summary needs. */
export async function getLeadSummary() {
  const { data, error } = await createClient()
    .from("crm_leads")
    .select("stage, deal_value, created_at");
  if (error) {
    console.error("[getLeadSummary]", error.message);
    return null;
  }
  return summariseLeads(data ?? []);
}
