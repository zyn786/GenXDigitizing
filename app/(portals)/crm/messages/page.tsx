import { createClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { Topbar } from "@/components/portals/Topbar";
import { ChatSystem } from "@/components/chat/ChatSystem";
import { loadChatConversations } from "@/lib/chat/load-conversations";
import type { AuthUser } from "@/types";

export const dynamic = "force-dynamic";

/**
 * Was a read-only list of every message with no way to reply. CRM staff now
 * get the same chat as the admin Support Inbox, scoped to their own
 * conversations (RLS messages_all already lets crm send).
 */
export default async function CRMMessagesPage() {
  const supabase = createClient();
  const user = await getAdminUser();
  const conversations = await loadChatConversations(supabase, user.id);
  const unread = conversations.reduce((n, c) => n + (c.unreadCount ?? 0), 0);
  const isAdmin = user.role === "admin";

  return (
    <>
      <Topbar
        title="Messages"
        subtitle={unread > 0 ? `${unread} unread` : "Chat with clients and the team"}
        user={user as unknown as AuthUser}
      />
      <div
        className="portal-content flex min-h-0 flex-1 flex-col"
        style={{ background: "var(--bg)", padding: 0 }}
      >
        <ChatSystem
          conversations={conversations}
          currentUserId={user.id}
          currentUserName={isAdmin ? "Support Team" : (user.full_name ?? "CRM Team")}
          currentUserRole={isAdmin ? "admin" : "crm"}
        />
      </div>
    </>
  );
}
