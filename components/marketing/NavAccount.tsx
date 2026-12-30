// @ts-nocheck
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, LayoutDashboard } from "lucide-react";
import { Glyph } from "@/components/ui/Glyph";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/client";

const PORTAL_HOME: Record<string, string> = {
  admin: "/admin",
  client: "/client",
  designer: "/designer",
  crm: "/admin/leads",
};

function NotifIcon({ name }: { name: string }) {
  const icons: Record<string, string> = {
    order_update: "📦",
    message: "💬",
    payment: "💳",
    system: "⚙️",
    sla_warning: "⚠️",
    review: "⭐",
  };
  return (
    <span>
      <Glyph e={icons[name] ?? "🔔"} />
    </span>
  );
}

export function NavAccount({ fallback }: { fallback: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [unread, setUnread] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (data.user) {
          supabase
            .from("users")
            .select("role")
            .eq("id", data.user.id)
            .single()
            .then(({ data: profile }) => {
              setUser({ ...data.user, role: profile?.role });
            });
          supabase
            .from("notifications")
            .select("id", { count: "exact", head: true })
            .eq("user_id", data.user.id)
            .eq("is_read", false)
            .then(({ count }) => setUnread(count ?? 0));
        }
      })
      .catch(() => {});
  }, []);

  function fetchNotifs() {
    if (!user) return;
    setLoadingNotifs(true);
    const supabase = createClient();
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => {
        setNotifications(data || []);
        setLoadingNotifs(false);
      });
  }

  function markRead(id: string) {
    const supabase = createClient();
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnread((p) => Math.max(0, p - 1));
    supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id)
      .then(() => {});
  }

  function markAllRead() {
    const supabase = createClient();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnread(0);
    supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .eq("is_read", false)
      .then(() => {});
  }

  if (!user) return <>{fallback}</>;

  const portalUrl = PORTAL_HOME[user.role] || "/client";

  return (
    <>
      <Link href={portalUrl} className="no-underline">
        <Button variant="ghost" size="sm" leftIcon={<LayoutDashboard size={14} />}>
          My Dashboard
        </Button>
      </Link>

      {/* Notification bell with dropdown */}
      <div className="relative">
        <button
          onClick={() => {
            setShowNotifs(!showNotifs);
            if (!showNotifs) fetchNotifs();
          }}
          aria-label="Notifications"
          aria-expanded={showNotifs}
          className="relative cursor-pointer rounded-[8px] border-none bg-transparent p-2 text-[var(--txt2)] transition-colors hover:bg-[var(--border)] hover:text-[var(--txt)]"
        >
          <Bell size={16} />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border-2 border-[var(--bg)] bg-[#DC2626] px-1 text-[9px] font-bold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>

        {showNotifs && (
          <>
            <div className="fixed inset-0 z-[65]" onClick={() => setShowNotifs(false)} />
            <div className="absolute right-0 top-11 z-[70] w-[calc(100vw-32px)] max-w-[320px] animate-fade-in-up overflow-hidden rounded-[14px] border border-[var(--border2)] bg-[var(--surface)] shadow-2xl">
              <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                <span className="font-syne text-[13px] font-bold text-[var(--txt)]">
                  Notifications
                </span>
                {unread > 0 && (
                  <button
                    onClick={markAllRead}
                    className="cursor-pointer border-none bg-transparent text-[12px] text-[#2563EB] hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto">
                {loadingNotifs ? (
                  <div className="py-8 text-center text-[13px] text-[var(--txt3)]">Loading...</div>
                ) : notifications.length === 0 ? (
                  <div className="py-8 text-center text-[13px] text-[var(--txt3)]">
                    No notifications yet
                  </div>
                ) : (
                  notifications.map((n: any) => (
                    <div
                      key={n.id}
                      className={`cursor-pointer border-b border-[var(--border)] px-4 py-3 transition-colors hover:bg-[var(--elevated)] ${!n.is_read ? "border-l-[3px] border-l-[#2563EB] bg-[#2563EB]/5" : ""}`}
                      onClick={() => {
                        markRead(n.id);
                        if (n.action_url) window.location.href = n.action_url;
                      }}
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 text-base">
                          <NotifIcon name={n.type} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-medium leading-snug text-[var(--txt)]">
                            {n.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[12px] text-[var(--txt2)]">
                            {n.body}
                          </p>
                        </div>
                        {!n.is_read && (
                          <span className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-[#2563EB]" />
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
