// @ts-nocheck
import { splitPlans } from "@/lib/subscriptions";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PORTAL_HOME, PORTAL_PATH_HEADER, salesCanOpen } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadSignedIn } from "@/lib/supabase/get-user";
import { Sidebar } from "@/components/portals/Sidebar";
import { PortalProviders } from "@/components/portals/PortalClientWrapper";
import { PageSkeleton } from "@/components/portals/PageSkeleton";

type Role = "admin" | "crm" | "client" | "designer";

interface PortalLayoutProps {
  children: React.ReactNode;
  requiredRole: Role;
}

/**
 * The menu with its numbers. They load after the page has started, so counting
 * them never holds the page back.
 */
async function SidebarWithCounts({ user }) {
  const supabase = createClient();
  let badgeCounts: Record<string, number> = {};
  let subscriptionStatus: string | null = null;
  if (user.role === "admin") {
    // One failed badge query must not error every admin page: allSettled +
    // null fallback keeps the layout alive while the badge shows 0.
    const settled = await Promise.allSettled([
      supabase.from("orders").select("*", { count: "exact", head: true }).eq("status", "submitted"),
      supabase
        .from("reviews")
        .select("*", { count: "exact", head: true })
        .eq("is_published", false),
      supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("is_read", false)
        .eq("user_id", user.id),
      supabase
        .from("order_edit_log")
        .select("*", { count: "exact", head: true })
        .eq("reviewed_by_admin", false),
    ]);
    const pick = (i: number) =>
      settled[i].status === "fulfilled"
        ? (settled[i] as PromiseFulfilledResult<{ count: number | null }>).value.count
        : null;
    const pendingOrders = pick(0);
    const pendingReviews = pick(1);
    const unreadNotifications = pick(2);
    const unreviewedEdits = pick(3);
    badgeCounts = {
      orders: (pendingOrders ?? 0) + (unreviewedEdits ?? 0),
      reviews: pendingReviews ?? 0,
      notifications: unreadNotifications ?? 0,
      leads: 0,
    };
  }
  if (user.role === "client" && user.client_id) {
    // The running plan, or the one waiting when nothing runs yet.
    const { data: subs } = await supabase
      .from("client_subscriptions")
      .select("status")
      .eq("client_id", user.client_id)
      .in("status", ["active", "pending", "cancellation_requested"])
      .order("created_at", { ascending: false })
      .limit(10);
    const { running, waiting } = splitPlans<{ status: string }>(subs ?? []);
    subscriptionStatus = (running ?? waiting)?.status ?? null;
  }

  return <Sidebar user={user} badgeCounts={badgeCounts} subscriptionStatus={subscriptionStatus} />;
}

export async function PortalLayout({ children, requiredRole }: PortalLayoutProps) {
  // 1. Check auth. The page inside shares this read.
  const signedIn = await loadSignedIn();
  if (!signedIn.user) redirect(`/login?redirect=/${requiredRole}`);

  // 2. Check the profile
  const { profile } = signedIn;
  if (!profile) redirect("/login?error=profile_missing");
  if (!profile.is_active) redirect("/login?error=account_disabled");

  // 3. Role check
  // Sales staff may open their own pages inside the admin panel, nothing else.
  const salesPage =
    profile.role === "crm" &&
    requiredRole === "admin" &&
    salesCanOpen((await headers()).get(PORTAL_PATH_HEADER));
  if (profile.role !== requiredRole && profile.role !== "admin" && !salesPage) {
    redirect(PORTAL_HOME[profile.role as Role] ?? "/client");
  }
  const user = {
    id: profile.id,
    email: profile.email,
    full_name: profile.full_name ?? "",
    role: profile.role as Role,
    avatar_url: profile.avatar_url ?? undefined,
    client_id: signedIn.client_id,
    designer_id: signedIn.designer_id,
  };

  return (
    <PortalProviders
      userId={user.id}
      role={user.role}
      userName={user.full_name}
      userEmail={user.email}
    >
      <div className="portal-layout">
        <div className="hidden flex-shrink-0 lg:flex">
          <Suspense fallback={<Sidebar user={user} />}>
            <SidebarWithCounts user={user} />
          </Suspense>
        </div>
        <main className="portal-main">
          <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
        </main>
      </div>
    </PortalProviders>
  );
}
