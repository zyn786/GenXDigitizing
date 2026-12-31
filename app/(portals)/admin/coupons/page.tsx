// @ts-nocheck
import { getAdminUser } from "@/lib/supabase/get-user";
import { createClient } from "@/lib/supabase/server";
import { Topbar } from "@/components/portals/Topbar";
import { CouponsAdmin } from "./CouponsAdmin";
import { redirect } from "next/navigation";
import { clientName } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminCouponsPage() {
  const user = await getAdminUser();
  if (!user || user.role !== "admin") redirect("/login");

  const supabase = createClient();

  const [{ data: coupons }, { data: people }] = await Promise.all([
    supabase.from("coupons").select("*").order("created_at", { ascending: false }),
    supabase
      .from("clients")
      .select("id, user_id, company_name, users ( full_name, email )")
      .limit(1000),
  ]);
  const clients = (people ?? [])
    .filter((c) => c.user_id)
    .map((c) => ({
      id: c.id,
      userId: c.user_id,
      name: clientName(c),
      email: c.users?.email ?? "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <Topbar title="Coupons" subtitle="Discount codes for customers" user={user} />
      <CouponsAdmin coupons={coupons ?? []} clients={clients} />
    </>
  );
}
