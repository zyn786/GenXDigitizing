// @ts-nocheck
export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { getClientInvoices } from "@/lib/supabase/client-queries";
import { describeInvoice } from "@/lib/pdf/invoice-data";
import { paymentOptions } from "@/lib/payments/options";
import { Topbar } from "@/components/portals/Topbar";
import { RealtimeRefresher } from "@/components/RealtimeRefresher";
import { ClientInvoicesUI } from "./InvoicesUI";

export default async function InvoicesPage(props) {
  const searchParams = await props.searchParams;
  const user = await getAdminUser();
  if (!user.client_id) redirect("/client");

  const invoices = (await getClientInvoices(user.client_id)).map((inv) => ({
    ...inv,
    title: describeInvoice(inv).title,
    orderNumber: inv.orders?.order_number ?? null,
  }));

  return (
    <>
      <Topbar title="Invoices" subtitle="Pay and download your receipts" user={user} />
      <ClientInvoicesUI
        invoices={invoices}
        options={await paymentOptions(createClient())}
        paymentStatus={typeof searchParams?.payment === "string" ? searchParams.payment : null}
        focusId={typeof searchParams?.pay === "string" ? searchParams.pay : null}
      />
      {/* A payment confirmed elsewhere shows up without a reload. */}
      <RealtimeRefresher
        configs={[
          {
            table: "invoices",
            filter: `client_id=eq.${user.client_id}`,
            events: ["INSERT", "UPDATE"],
          },
        ]}
      />
    </>
  );
}
