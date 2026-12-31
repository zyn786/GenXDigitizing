// @ts-nocheck
"use client";

import { Glyph } from "@/components/ui/Glyph";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import NextImage from "next/image";
import { Bell, X, LogOut, Home } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useNotificationContext } from "@/hooks/NotificationProvider";
import { requestNotificationPermission } from "@/lib/notify";
import { formatRelative } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { notificationHref } from "@/lib/navigation";
import { groupNotices, noticeText } from "@/lib/notification-view";
import type { AuthUser, NotifType } from "@/types";

const NOTIF_ICONS: Record<NotifType, string> = {
  order_update: "📦",
  message: "💬",
  payment: "💳",
  system: "⚙️",
  sla_warning: "⚠️",
  review: "⭐",
};

const NOTIF_COLORS: Record<NotifType, { border: string; bg: string; dot: string }> = {
  order_update: { border: "rgba(59,130,246,0.45)", bg: "rgba(59,130,246,0.10)", dot: "#3B82F6" },
  message: { border: "rgba(59,130,246,0.45)", bg: "rgba(59,130,246,0.10)", dot: "#3B82F6" },
  payment: { border: "rgba(16,185,129,0.45)", bg: "rgba(16,185,129,0.10)", dot: "#10B981" },
  system: { border: "rgba(6,182,212,0.45)", bg: "rgba(6,182,212,0.10)", dot: "#06B6D4" },
  sla_warning: { border: "rgba(249,115,22,0.45)", bg: "rgba(249,115,22,0.10)", dot: "#F97316" },
  review: { border: "rgba(249,115,22,0.45)", bg: "rgba(249,115,22,0.10)", dot: "#F97316" },
};

interface TopbarProps {
  title: string;
  subtitle?: string;
  /** Only the role is known while the page is still loading. */
  user: Pick<AuthUser, "role"> & Partial<AuthUser>;
}

export function Topbar({ title, subtitle, user }: TopbarProps) {
  const router = useRouter();
  const supabase = createClient();
  const [showNotifs, setShowNotifs] = useState(false);
  const { notifications, unreadCount, markAllRead, markRead } = useNotificationContext();

  const handleSignOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch {}
    toast.success("Signed out");
    router.push("/home");
  };

  return (
    <header className="portal-topbar">
      {/* Left: logo + title */}
      <div className="flex items-center gap-2 sm:gap-3">
        <NextImage
          src="/images/black_logo.png"
          alt="genxdigitizing"
          width={2000}
          height={1000}
          className="mr-2 h-6 w-auto flex-shrink-0 sm:h-7 lg:hidden"
        />
        <div>
          <h1 className="font-syne text-[15px] font-bold leading-tight text-[var(--txt)] sm:text-[17px]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--txt3)] sm:text-[12px]">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-1">
        {/* Back to Homepage */}
        <Link
          href="/"
          aria-label="Back to homepage"
          className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 no-underline transition-colors hover:bg-[var(--elevated)] hover:text-[var(--txt)]"
          style={{ color: "var(--txt2)" }}
        >
          <Home size={14} />
          <span className="hidden text-[13px] font-medium lg:inline">Site</span>
        </Link>

        {/* Logout */}
        <button
          onClick={handleSignOut}
          aria-label="Logout"
          className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 transition-colors hover:bg-[var(--elevated)] hover:text-[var(--txt)]"
          style={{ color: "var(--txt2)" }}
        >
          <LogOut size={14} />
          <span className="hidden text-[13px] font-medium lg:inline">Log out</span>
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => {
              setShowNotifs((v) => !v);
              requestNotificationPermission(user?.id);
            }}
            aria-label="Notifications"
            aria-expanded={showNotifs}
            className={cn(
              "relative flex h-9 w-9 items-center justify-center rounded-lg transition-colors",
              "text-[var(--txt2)] hover:bg-[var(--elevated)] hover:text-[var(--txt)]",
              showNotifs && "bg-[var(--elevated)] text-[var(--txt)]"
            )}
          >
            <Bell size={17} />
            {unreadCount > 0 && (
              <span
                className="num absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border-2 border-[var(--surface)] px-1 text-[9px] font-bold text-white"
                style={{ background: "#DC2626" }}
              >
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {/* Dropdown */}
          {showNotifs && (
            <>
              {/* Backdrop */}
              <div className="fixed inset-0 z-[65]" onClick={() => setShowNotifs(false)} />

              <div className="absolute right-0 top-11 z-[70] w-80 animate-fade-in-up overflow-hidden rounded-xl border border-[var(--border2)] bg-[var(--surface)] shadow-[0_12px_32px_rgba(16,24,40,0.12)]">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-syne text-[13px] font-bold">Notifications</span>
                    {unreadCount > 0 && (
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white"
                        style={{ background: "#DC2626" }}
                      >
                        {unreadCount}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllRead}
                        className="text-[11px] font-medium text-[#2563EB] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                    <button
                      onClick={() => setShowNotifs(false)}
                      aria-label="Close notifications"
                      className="text-[var(--txt3)] transition-colors hover:text-[var(--txt)]"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {/* List */}
                <div className="max-h-80 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="py-10 text-center">
                      <p className="mb-2 text-2xl">
                        <Glyph e="🔔" />
                      </p>
                      <p className="text-[13px] text-[var(--txt3)]">No notifications yet</p>
                    </div>
                  ) : (
                    groupNotices(notifications).map((n) => {
                      const text = noticeText(n);
                      const nc = NOTIF_COLORS[n.type] ?? NOTIF_COLORS.system;
                      return (
                        <div
                          key={n.id}
                          className={cn(
                            "border-b border-[var(--border)] px-4 py-3 last:border-b-0",
                            "cursor-pointer transition-colors hover:bg-[var(--elevated)]"
                          )}
                          style={{
                            background: !n.is_read ? nc.bg : "transparent",
                            borderLeft: !n.is_read
                              ? `3px solid ${nc.border}`
                              : "3px solid transparent",
                          }}
                          onClick={async () => {
                            if (!n.is_read) {
                              await Promise.all(n.ids.map((id) => markRead(id))).catch(() => {});
                            }
                            const href = notificationHref(n.action_url, user?.role);
                            if (href) window.location.href = href;
                          }}
                        >
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex-shrink-0 text-base">
                              <Glyph e={NOTIF_ICONS[n.type] ?? "🔔"} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-[12px] font-medium leading-snug text-[var(--txt)]">
                                  {text.title}
                                </p>
                                {!n.is_read && (
                                  <span
                                    className="mt-1 h-2 w-2 flex-shrink-0 rounded-full"
                                    style={{ background: nc.dot }}
                                  />
                                )}
                              </div>
                              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--txt2)]">
                                {text.body}
                              </p>
                              <p className="mt-1 text-[10px] text-[var(--txt3)]">
                                {formatRelative(n.created_at)}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* View all footer */}
                <Link
                  href={`/${user.role === "crm" ? "admin" : user.role}/notifications`}
                  onClick={() => setShowNotifs(false)}
                  className="block border-t border-[var(--border)] py-3 text-center text-[12px] font-semibold text-[#2563EB] no-underline transition-colors hover:bg-[#2563EB]/5"
                >
                  View all notifications →
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
