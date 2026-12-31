import { createClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { Topbar } from "@/components/portals/Topbar";
import { ChatSystem } from "@/components/chat/ChatSystem";
import { loadChatConversations } from "@/lib/chat/load-conversations";
import type { AuthUser } from "@/types";

export const dynamic = "force-dynamic";

export default async function AdminMessagesPage() {
  const supabase = createClient();
  const adminUser = await getAdminUser();
  const conversations = await loadChatConversations(supabase, adminUser.id);

  const isAdmin = adminUser.role === "admin";

  return (
    <>
      <Topbar
        title="Messages"
        subtitle="All client communications"
        user={adminUser as unknown as AuthUser}
      />
      <div
        className="portal-content flex min-h-0 flex-1 flex-col"
        style={{ background: "var(--bg)", padding: 0 }}
      >
        <ChatSystem
          conversations={conversations}
          currentUserId={adminUser.id}
          currentUserName={isAdmin ? "Support Team" : adminUser.full_name || "Sales Team"}
          currentUserRole={isAdmin ? "admin" : "crm"}
        />
      </div>
    </>
  );
}
