// @ts-nocheck
"use client";

import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { useNotificationContext } from "./NotificationProvider";

interface BadgeState {
  orders: number;
  invoices: number;
  notifications: number;
  total: number;
}

const Ctx = createContext<BadgeState | null>(null);

export function useBadges() {
  const c = useContext(Ctx);
  if (!c) throw new Error("Missing BadgeProvider");
  return c;
}

export function BadgeProvider({
  userId,
  children,
}: {
  userId: string | undefined;
  children: React.ReactNode;
}) {
  const supabase = useRef(createClient());
  const { unreadCount } = useNotificationContext();
  const [badges, setBadges] = useState<BadgeState>({
    orders: 0,
    invoices: 0,
    notifications: 0,
    total: 0,
  });
  const subscribedRef = useRef(false);
  const channelRef = useRef<any>(null);

  // Sync notifications count
  useEffect(() => {
    setBadges((p) => ({ ...p, notifications: unreadCount }));
  }, [unreadCount]);

  const fetchCounts = useCallback(async () => {
    if (!userId) return;
    const [{ count: pendingOrders }, { count: pendingInvoices }] = await Promise.all([
      supabase.current
        .from("orders")
        .select("*", { count: "exact", head: true })
        .eq("status", "submitted"),
      supabase.current
        .from("invoices")
        .select("*", { count: "exact", head: true })
        .eq("status", "pending"),
    ]);
    setBadges((p) => ({
      orders: pendingOrders ?? 0,
      invoices: pendingInvoices ?? 0,
      notifications: p.notifications,
      total: (pendingOrders ?? 0) + (pendingInvoices ?? 0) + p.notifications,
    }));
  }, [userId]);

  // Subscribe to realtime
  useEffect(() => {
    if (!userId || subscribedRef.current) return;
    subscribedRef.current = true;
    fetchCounts();

    const channel = supabase.current.channel(`badges-${userId}`);
    channelRef.current = channel;

    const refetch = () => fetchCounts();

    channel
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "orders" }, refetch)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders" }, refetch)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "invoices" }, refetch)
      .subscribe((status: string) => {
        if (status === "CLOSED" || status === "CHANNEL_ERROR") {
          console.warn("[BadgeProvider] Realtime disconnected:", status);
          subscribedRef.current = false;
        }
      });

    return () => {
      if (channelRef.current) {
        supabase.current.removeChannel(channelRef.current);
        channelRef.current = null;
        subscribedRef.current = false;
      }
    };
  }, [userId, fetchCounts]);

  /**
   * Refresh when the tab becomes visible again.
   *
   * Staff leave this open in a background tab. Without this the counts freeze
   * at whenever the page loaded and show a stale number until a manual reload.
   */
  useEffect(() => {
    if (!userId) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") fetchCounts();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [userId, fetchCounts]);

  return <Ctx.Provider value={badges}>{children}</Ctx.Provider>;
}
