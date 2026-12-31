// @ts-nocheck
import { createClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { Topbar } from "@/components/portals/Topbar";
import { AdminReviewsUI } from "./ReviewsUI";

export const dynamic = "force-dynamic";

export default async function AdminReviewsPage() {
  const supabase = createClient();
  const user = await getAdminUser();

  const { data: reviews } = await supabase
    .from("reviews")
    .select(
      `
      id, stars, text, is_published, created_at,
      clients ( id, company_name, users ( full_name, avatar_url ) ),
      orders ( id, order_number, service_tiers ( label ) )
    `
    )
    .order("created_at", { ascending: false });

  return (
    <>
      <Topbar title="Reviews" subtitle="What customers say about finished orders" user={user} />
      <AdminReviewsUI reviews={reviews ?? []} canModerate={user.role === "admin"} />
    </>
  );
}
