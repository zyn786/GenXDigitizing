// @ts-nocheck
import { getAdminUser } from "@/lib/supabase/get-user";
import { Topbar } from "@/components/portals/Topbar";
import { WhatsAppUpdates } from "@/components/portals/WhatsAppUpdates";
import { NotificationsPage } from "@/components/portals/NotificationsPage";

export const dynamic = "force-dynamic";

export default async function ClientNotificationsPage() {
  const user = await getAdminUser();
  return (
    <>
      <Topbar title="Notifications" subtitle="Your alerts and updates" user={user} />
      <WhatsAppUpdates />
      <NotificationsPage
        userName={user.full_name ?? undefined}
        userAvatar={user.avatar_url}
        userRole={user.role}
      />
    </>
  );
}
