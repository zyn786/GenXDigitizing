"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCheck, RefreshCw } from "lucide-react";
import { useNotificationContext } from "@/hooks/NotificationProvider";
import { cn, formatRelative } from "@/lib/utils";
import { notificationHref } from "@/lib/navigation";
import { dayLabel, groupNotices, noticeText, type Notice } from "@/lib/notification-view";
import { BTN, EmptyNote, FilterTabs } from "@/components/portals/ListTools";
import type { NotifType } from "@/types";

const LABEL: Record<NotifType, string> = {
  order_update: "Orders",
  message: "Messages",
  payment: "Payments",
  sla_warning: "Deadlines",
  review: "Reviews",
  system: "Other",
};

export function NotificationsPage({
  userRole,
}: {
  userName?: string;
  userAvatar?: string;
  userRole?: string;
}) {
  const { notifications, unreadCount, loading, markAllRead, markRead, refetch } =
    useNotificationContext();
  const [filter, setFilter] = useState<string>("all");
  const [refreshing, setRefreshing] = useState(false);

  const notices = useMemo(() => groupNotices(notifications), [notifications]);
  const days = useMemo(() => {
    const out: { label: string; items: Notice[] }[] = [];
    for (const n of notices) {
      if (filter === "unread" ? n.is_read : filter !== "all" && n.type !== filter) continue;
      const label = dayLabel(n.created_at);
      const last = out[out.length - 1];
      if (last?.label === label) last.items.push(n);
      else out.push({ label, items: [n] });
    }
    return out;
  }, [notices, filter]);

  async function refresh() {
    setRefreshing(true);
    try {
      await refetch();
    } catch {
      toast.error("Not refreshed. Check your connection and try again.");
    } finally {
      setRefreshing(false);
    }
  }

  if (loading) {
    return (
      <p role="status" className="px-4 py-16 text-center text-sm text-[var(--txt2)]">
        Loading notifications…
      </p>
    );
  }

  return (
    <div className="portal-content">
      <div className="mx-auto max-w-[900px]">
        {notices.length > 0 && (
          <div className="mb-4 flex flex-col-reverse gap-2 md:flex-row md:items-center md:justify-between">
            <FilterTabs
              label="Filter notifications"
              value={filter}
              onChange={setFilter}
              tabs={[
                { key: "all", label: "All", count: notices.length },
                {
                  key: "unread",
                  label: "Unread",
                  count: notices.filter((n) => !n.is_read).length,
                },
                ...(Object.keys(LABEL) as NotifType[]).map((type) => ({
                  key: type,
                  label: LABEL[type],
                  count: notices.filter((n) => n.type === type).length,
                })),
              ]}
            />
            <div className="flex flex-shrink-0 justify-end gap-2">
              {unreadCount > 0 && (
                <button type="button" onClick={markAllRead} className={BTN}>
                  <CheckCheck size={15} aria-hidden="true" /> Mark all read
                </button>
              )}
              <button type="button" onClick={refresh} aria-label="Refresh" className={BTN}>
                <RefreshCw
                  size={15}
                  aria-hidden="true"
                  className={cn(refreshing && "animate-spin")}
                />
              </button>
            </div>
          </div>
        )}

        {days.length === 0 ? (
          <EmptyNote
            title={
              filter === "all"
                ? "No notifications yet"
                : filter === "unread"
                  ? "You have read everything"
                  : "Nothing here"
            }
            body={filter === "all" ? "Order updates and messages will show up here." : undefined}
          />
        ) : (
          days.map((day) => (
            <section key={day.label} className="mb-5">
              <h2
                className="mb-2 px-1 text-[13px] font-semibold text-[var(--txt2)]"
                style={{ fontFamily: 'var(--font-inter), "Inter", sans-serif' }}
              >
                {day.label}
              </h2>
              <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                {day.items.map((n) => {
                  const text = noticeText(n);
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={async () => {
                          // Finish saving before the page changes, or it is lost.
                          if (!n.is_read) {
                            await Promise.all(n.ids.map((id) => markRead(id))).catch(() => {});
                          }
                          const href = notificationHref(n.action_url, userRole);
                          if (href) window.location.href = href;
                        }}
                        className={cn(
                          "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--elevated)] sm:px-5",
                          !n.is_read && "bg-[#F5F8FF]"
                        )}
                      >
                        {!n.is_read && (
                          <span
                            aria-hidden="true"
                            className="mt-2 h-2 w-2 flex-shrink-0 rounded-full bg-[#2563EB]"
                          />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-3">
                            <span
                              className={cn(
                                "min-w-0 text-[15px] leading-snug text-[var(--txt)] [overflow-wrap:anywhere]",
                                n.is_read ? "font-medium" : "font-semibold"
                              )}
                            >
                              {text.title}
                              {!n.is_read && <span className="sr-only"> (unread)</span>}
                            </span>
                            <span className="flex-shrink-0 text-[12.5px] text-[var(--txt2)]">
                              {day.label === "Today"
                                ? formatRelative(n.created_at)
                                : new Date(n.created_at).toLocaleTimeString("en-US", {
                                    hour: "numeric",
                                    minute: "2-digit",
                                  })}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-sm leading-relaxed text-[var(--txt2)] [overflow-wrap:anywhere]">
                            {text.body}
                            {n.ids.length > 1 && ` ${n.ids.length} reminders.`}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
