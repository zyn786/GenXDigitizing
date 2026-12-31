// @ts-nocheck
export const dynamic = "force-dynamic";

import { getAdminUser } from "@/lib/supabase/get-user";
import { createClient } from "@/lib/supabase/server";
import { Topbar } from "@/components/portals/Topbar";
import { isPayPalConfigured } from "@/lib/payments/paypal";
import { AdminInvoicesUI } from "./InvoicesUI";

export default async function AdminInvoicesPage(props: {
  searchParams: Promise<{ filter?: string; record?: string }>;
}) {
  const { filter, record } = await props.searchParams;
  const user = await getAdminUser();
  const supabase = createClient();

  const { data: invoices } = await supabase
    .from("invoices")
    .select(
      `
      id, invoice_number, amount, currency, status, notes,
      payoneer_ref, payoneer_checkout_url, pdf_url,
      paid_at, created_at, due_at,
      order_id,
      orders ( id, order_number, status, turnaround, output_format, service_tiers(label) ),
      clients ( id, company_name, tier, users(full_name, email) )
    `
    )
    .order("created_at", { ascending: false });

  return (
    <>
      <Topbar title="Invoices" subtitle="Record payments and send receipts" user={user} />
      <AdminInvoicesUI
        invoices={invoices ?? []}
        paypalAuto={isPayPalConfigured()}
        initialFilter={filter}
        recordId={record}
      />
    </>
  );
}
