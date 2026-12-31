"use client";

import { useState } from "react";
import { useNotificationContext } from "@/hooks/NotificationProvider";
import { formatRelative } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { CheckCheck, Loader2, RefreshCw } from "lucide-react";
import type { NotifType } from "@/types";
import { notificationHref } from "@/lib/navigation";
import { BTN, EmptyNote, FilterTabs } from "@/components/portals/ListTools";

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

  const filtered =
    filter === "all" ? notifications : notifications.filter((n) => n.type === filter);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } catch {
      toast.error("Refresh failed. Check your connection and try again.");
    } finally {
      setTimeout(() => setRefreshing(false), 600);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center overflow-y-auto">
        <Loader2 className="h-8 w-8 animate-spin" style={{ color: "#2563EB" }} />
      </div>
    );
  }

  return (
    <div
      className="flex-1 overflow-y-auto px-3 py-4 sm:px-4 sm:py-5 md:px-6"
      style={{ maxWidth: 900, margin: "0 auto", width: "100%" }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--txt2)]">
          {unreadCount > 0 ? `${unreadCount} unread` : "Nothing new"}
        </p>
        <div className="flex gap-2">
          {unreadCount > 0 && (
            <button type="button" onClick={markAllRead} className={BTN}>
              <CheckCheck size={15} aria-hidden="true" /> Mark all read
            </button>
          )}
          <button type="button" onClick={handleRefresh} aria-label="Refresh" className={BTN}>
            <RefreshCw size={15} aria-hidden="true" className={cn(refreshing && "animate-spin")} />
          </button>
        </div>
      </div>

      {notifications.length > 0 && (
        <div className="mb-4">
          <FilterTabs
            label="Filter notifications"
            value={filter}
            onChange={setFilter}
            tabs={[
              { key: "all", label: "All", count: notifications.length },
              ...(Object.keys(LABEL) as NotifType[]).map((type) => ({
                key: type,
                label: LABEL[type],
                count: notifications.filter((n) => n.type === type).length,
              })),
            ]}
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyNote
          title={filter === "all" ? "No notifications yet" : "Nothing here"}
          body={
            filter === "all"
              ? "Order updates and messages will show up here."
              : "Try another filter."
          }
        />
      ) : (
        <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {filtered.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => {
                  markRead(n.id);
                  const href = notificationHref(n.action_url, userRole);
                  if (href) window.location.href = href;
                }}
                className={cn(
                  "flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--elevated)] sm:px-5",
                  !n.is_read && "bg-[#F5F8FF]"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-2 h-2 w-2 flex-shrink-0 rounded-full",
                    n.is_read ? "bg-transparent" : "bg-[#2563EB]"
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span
                      className={cn(
                        "min-w-0 text-[15px] text-[var(--txt)]",
                        n.is_read ? "font-medium" : "font-semibold"
                      )}
                    >
                      {n.title || "Notification"}
                      {!n.is_read && <span className="sr-only"> (unread)</span>}
                    </span>
                    <span className="flex-shrink-0 text-[12.5px] text-[var(--txt2)]">
                      {formatRelative(n.created_at)}
                    </span>
                  </span>
                  <span className="mt-0.5 block break-words text-sm leading-relaxed text-[var(--txt2)]">
                    {n.body}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
