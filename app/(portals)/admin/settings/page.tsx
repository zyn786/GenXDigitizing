// @ts-nocheck
import { createClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { loadPaypalLink } from "@/lib/payments/options";
import { isPayPalConfigured } from "@/lib/payments/paypal";
import { Topbar } from "@/components/portals/Topbar";
import { AdminSettingsUI } from "./SettingsUI";
import { composeFrom, composeReplyTo } from "@/lib/email/address";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const user = await getAdminUser();

  // Sender identity lives in the deployment environment, not the database, and
  // these are not NEXT_PUBLIC vars so the client cannot read them. Pass them
  // through so the UI can show what is actually configured rather than the
  // hardcoded defaults it used to display.
  const sender = {
    from: composeFrom(),
    replyTo: composeReplyTo(),
  };

  const paypal = {
    live: process.env.PAYPAL_ENV !== "sandbox",
    ready: isPayPalConfigured(),
    link: await loadPaypalLink(createClient()),
    webhook: Boolean(process.env.PAYPAL_WEBHOOK_ID),
    manual: Boolean(process.env.MANUAL_PAYMENT_DETAILS),
  };

  return (
    <>
      <Topbar title="Settings" subtitle="Your account, payments and emails" user={user} />
      <AdminSettingsUI user={user} sender={sender} paypalEnv={paypal} startTab={tab} />
    </>
  );
}
