// @ts-nocheck
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PORTAL_HOME, PORTAL_PATH_HEADER, salesCanOpen } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadSignedIn } from "@/lib/supabase/get-user";
import { Sidebar } from "@/components/portals/Sidebar";
import { PortalProviders } from "@/components/portals/PortalClientWrapper";
import {
  Skeleton,
  SkeletonPageHeader,
  SkeletonStatRow,
  SkeletonContentBlock,
} from "@/components/ui/Skeleton";

function PortalContentSkeleton() {
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Topbar placeholder */}
      <div className="flex h-12 flex-shrink-0 items-center border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:h-14 sm:px-6">
        <Skeleton className="h-[18px] w-32 rounded-md sm:w-40" />
      </div>
      {/* Content */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        <SkeletonPageHeader />
        <SkeletonStatRow count={4} />
        <SkeletonContentBlock height={200} />
      </div>
    </div>
  );
}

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
        .from("messages")
        .select("*", { count: "exact", head: true })
        .eq("is_read", false)
        .neq("from_user", user.id),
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
    const unreadMessages = pick(1);
    const pendingReviews = pick(2);
    const unreadNotifications = pick(3);
    const unreviewedEdits = pick(4);
    badgeCounts = {
      orders: (pendingOrders ?? 0) + (unreviewedEdits ?? 0),
      messages: unreadMessages ?? 0,
      reviews: pendingReviews ?? 0,
      notifications: unreadNotifications ?? 0,
      leads: 0,
    };
  }
  if (user.role === "client" && user.client_id) {
    // Newest live row; maybeSingle() returned null whenever two rows matched.
    const { data: subs } = await supabase
      .from("client_subscriptions")
      .select("status")
      .eq("client_id", user.client_id)
      .in("status", ["active", "pending", "cancellation_requested"])
      .order("created_at", { ascending: false })
      .limit(1);
    subscriptionStatus = subs?.[0]?.status || null;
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
          <Suspense fallback={<PortalContentSkeleton />}>{children}</Suspense>
        </main>
      </div>
    </PortalProviders>
  );
}
