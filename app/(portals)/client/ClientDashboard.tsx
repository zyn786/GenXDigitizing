"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowUpRight,
  Camera,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Crown,
  CreditCard,
  Loader2,
  Package,
  Plus,
  Sparkles,
  Star,
  Wallet,
} from "lucide-react";
import { Glyph } from "@/components/ui/Glyph";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatRelative } from "@/lib/utils";
import { getCreditCost, PLAN_CONFIG } from "@/lib/plans";
import { ORDER_STEPS, etaLabel, orderProgress } from "@/lib/order-progress";

const BLUE = "#2563EB";
const card = { background: "var(--surface)", border: "1px solid var(--border)" };

const CATEGORIES: Record<string, { label: string; emoji: string; tint: string }> = {
  digitizing: { label: "Embroidery Digitizing", emoji: "🧵", tint: "#2563EB" },
  vector: { label: "Vector Redraw", emoji: "✏️", tint: "#0891B2" },
  sewout: { label: "Patch Design", emoji: "🪡", tint: "#059669" },
};

const PERKS = ["Free format conversion", "Unlimited revisions", "Rush 6h free", "Urgent 3h free"];

export function ClientDashboard({
  user,
  tiers,
  stats,
  recentOrders,
  awaitingReview,
  unpaidInvoices,
  subscription,
  extraCredits,
}: any) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user.avatar_url || null);
  const [uploading, setUploading] = useState(false);
  // Times depend on the viewer's clock and timezone, so they render after
  // mount to keep the server and browser HTML identical.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  // Live updates: order status, invoices and plan changes refresh the page.
  useEffect(() => {
    if (!user.client_id) return;
    const supabase = createClient();
    const filter = `client_id=eq.${user.client_id}`;
    const refresh = () => router.refresh();
    const channel = supabase
      .channel(`client-dashboard-${user.client_id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "orders", filter }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "invoices", filter }, refresh)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "client_subscriptions", filter },
        refresh
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user.client_id, router]);

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Photo must be under 5 MB");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("userId", user.id);
      fd.append("file", file);
      const res = await fetch("/api/client/avatar", { method: "POST", body: fd });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setAvatarUrl(data.url);
      toast.success("Profile photo updated");
    } catch {
      toast.error("Upload failed. Check your connection and try again.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  const firstName = (user.full_name || "").trim().split(/\s+/)[0] || "there";
  const initials =
    (user.full_name || "?")
      .trim()
      .split(/\s+/)
      .map((n: string) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?";

  const summary =
    stats.total === 0
      ? "Place your first order: free revisions, every format, and your design back fast."
      : stats.active > 0
        ? `${stats.active} order${stats.active === 1 ? "" : "s"} in progress`
        : "All caught up. Ready for your next design?";

  const grouped: Record<string, any[]> = {};
  for (const t of tiers) (grouped[t.category] ??= []).push(t);

  const activeSub = subscription?.status === "active" ? subscription : null;
  const unpaidTotal = unpaidInvoices.reduce((s: number, i: any) => s + Number(i.amount), 0);

  const tiles = [
    {
      label: "In progress",
      value: String(stats.active),
      icon: <Clock size={16} />,
      tint: "#F97316",
    },
    {
      label: "Delivered",
      value: String(stats.delivered),
      icon: <CheckCircle2 size={16} />,
      tint: "#16A34A",
    },
    { label: "Total orders", value: String(stats.total), icon: <Package size={16} />, tint: BLUE },
    {
      label: "Total paid",
      value: formatCurrency(stats.totalSpent, "USD", stats.totalSpent >= 10_000),
      icon: <Wallet size={16} />,
      tint: "#0891B2",
    },
  ];

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      {/* ── Welcome ── */}
      <section className="mb-4 rounded-xl p-4 sm:p-5" style={card}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              aria-label="Change profile photo"
              title="Change profile photo"
              className="group relative h-14 w-14 flex-shrink-0 overflow-hidden rounded-full border-2 sm:h-16 sm:w-16"
              style={{ borderColor: "var(--border)" }}
            >
              {avatarUrl ? (
                <Image fill src={avatarUrl} alt="" className="object-cover" sizes="64px" />
              ) : (
                <span
                  className="flex h-full w-full items-center justify-center font-syne text-lg font-bold text-white"
                  style={{ background: BLUE }}
                >
                  {initials}
                </span>
              )}
              <span
                className={`absolute inset-0 flex items-center justify-center bg-black/45 transition-opacity ${
                  uploading
                    ? "opacity-100"
                    : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                }`}
              >
                {uploading ? (
                  <Loader2 size={16} className="animate-spin text-white" />
                ) : (
                  <Camera size={16} className="text-white" />
                )}
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarUpload}
              className="hidden"
            />
            <div className="min-w-0">
              <h2
                className="truncate font-syne text-lg font-bold leading-tight sm:text-xl"
                style={{ color: "var(--txt)" }}
              >
                Welcome back, {firstName} <Glyph e="👋" />
              </h2>
              <p className="mt-1 text-[13px]" style={{ color: "var(--txt2)" }}>
                {summary}
              </p>
            </div>
          </div>
          <div className="flex gap-2 sm:flex-shrink-0">
            <Link
              href="/client/new-order"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-[13px] font-semibold text-white no-underline transition-colors hover:bg-[#1D4ED8] sm:flex-none"
              style={{ background: BLUE }}
            >
              <Plus size={15} /> New order
            </Link>
            <Link
              href="/client/my-orders"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-4 py-2.5 text-[13px] font-semibold no-underline transition-colors hover:bg-black/[0.03] sm:flex-none"
              style={{ borderColor: "var(--border)", color: "var(--txt)" }}
            >
              <ClipboardList size={15} /> My orders
            </Link>
          </div>
        </div>

        {/* Plan strip */}
        <div className="mt-4 border-t pt-3.5" style={{ borderColor: "var(--border)" }}>
          <PlanStrip
            subscription={subscription}
            activeSub={activeSub}
            extraCredits={extraCredits}
            now={now}
          />
        </div>
      </section>

      {/* ── Needs your attention ── */}
      {(unpaidInvoices.length > 0 || awaitingReview > 0) && (
        <section className="mb-4 space-y-2">
          {unpaidInvoices.length > 0 && (
            <ActionRow
              tint="#EA580C"
              icon={<CreditCard size={17} />}
              title={
                unpaidInvoices.length === 1
                  ? `Invoice ${unpaidInvoices[0].invoice_number ?? ""} is ready to pay`
                  : `${unpaidInvoices.length} invoices are ready to pay`
              }
              body={`${formatCurrency(unpaidTotal)} due${
                unpaidInvoices.length === 1 && unpaidInvoices[0].orders?.order_number
                  ? ` for ${unpaidInvoices[0].orders.order_number}`
                  : ""
              }`}
              cta={
                unpaidInvoices.length === 1
                  ? { label: "Pay now", href: `/client/invoices?pay=${unpaidInvoices[0].id}` }
                  : { label: "Pay invoices", href: "/client/invoices" }
              }
            />
          )}
          {awaitingReview > 0 && (
            <ActionRow
              tint="#D97706"
              icon={<Star size={17} />}
              title={`${awaitingReview} delivered order${awaitingReview === 1 ? "" : "s"} waiting for your review`}
              body="Reviews earn you free priority on your next order."
              cta={{ label: "Leave a review", href: "/client/my-orders" }}
            />
          )}
        </section>
      )}

      {/* ── Key numbers ── */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl p-3.5 sm:p-4" style={card}>
            <div className="mb-2 flex items-center gap-2">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg"
                style={{ background: `${t.tint}14`, color: t.tint }}
              >
                {t.icon}
              </span>
              <span className="text-[12px] font-medium" style={{ color: "var(--txt2)" }}>
                {t.label}
              </span>
            </div>
            <div className="font-syne text-2xl font-bold" style={{ color: "var(--txt)" }}>
              {t.value}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        {/* ── Orders ── */}
        <section className="overflow-hidden rounded-xl lg:col-span-3" style={card}>
          <div className="flex items-center justify-between px-4 pb-3 pt-4 sm:px-5">
            <h3 className="font-syne text-sm font-bold" style={{ color: "var(--txt)" }}>
              Your orders
            </h3>
            {recentOrders.length > 0 && (
              <Link
                href="/client/my-orders"
                className="inline-flex items-center gap-1 text-[12px] font-semibold no-underline hover:underline"
                style={{ color: BLUE }}
              >
                View all <ArrowUpRight size={12} />
              </Link>
            )}
          </div>

          {recentOrders.length === 0 ? (
            <div className="px-5 pb-8 pt-4 text-center">
              <span
                className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl"
                style={{ background: `${BLUE}14`, color: BLUE }}
              >
                <Package size={20} />
              </span>
              <p className="text-sm font-semibold" style={{ color: "var(--txt)" }}>
                No orders yet
              </p>
              <p className="mb-4 mt-1 text-[13px]" style={{ color: "var(--txt3)" }}>
                Upload your artwork and we&apos;ll turn it into a stitch-ready file.
              </p>
              <Link
                href="/client/new-order"
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-[13px] font-semibold text-white no-underline hover:bg-[#1D4ED8]"
                style={{ background: BLUE }}
              >
                <Plus size={14} /> Place your first order
              </Link>
            </div>
          ) : (
            <ul>
              {recentOrders.map((o: any) => (
                <OrderRow key={o.id} order={o} now={now} />
              ))}
            </ul>
          )}
        </section>

        {/* ── Pricing ── */}
        <section className="rounded-xl p-4 sm:p-5 lg:col-span-2" style={card}>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-syne text-sm font-bold" style={{ color: "var(--txt)" }}>
              {activeSub ? "Credits per design" : "Prices"}
            </h3>
            <Link
              href="/client/new-order"
              className="inline-flex items-center gap-1 text-[12px] font-semibold no-underline hover:underline"
              style={{ color: BLUE }}
            >
              Order now <ArrowUpRight size={12} />
            </Link>
          </div>

          <div className="space-y-3">
            {Object.entries(grouped).map(([cat, list]) => {
              const meta = CATEGORIES[cat] ?? { label: cat, emoji: "📋", tint: BLUE };
              return (
                <div key={cat}>
                  <div
                    className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide"
                    style={{ color: meta.tint }}
                  >
                    <Glyph e={meta.emoji} /> {meta.label}
                  </div>
                  <ul
                    className="overflow-hidden rounded-lg border"
                    style={{ borderColor: "var(--border)" }}
                  >
                    {list.map((t: any, i: number) => {
                      const credits = activeSub
                        ? getCreditCost(activeSub.plan, !!t.is_big_design, t.credit_cost)
                        : null;
                      return (
                        <li
                          key={t.id}
                          className="flex items-center gap-2 px-3 py-2 text-[12.5px]"
                          style={{ borderTop: i ? "1px solid var(--border)" : undefined }}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="font-medium" style={{ color: "var(--txt)" }}>
                              {t.label}
                            </span>
                            {t.size_desc && (
                              <span className="ml-1.5 text-[11px]" style={{ color: "var(--txt3)" }}>
                                {t.size_desc}
                              </span>
                            )}
                          </span>
                          {t.est_hours && (
                            <span
                              className="hidden text-[11px] sm:inline"
                              style={{ color: "var(--txt3)" }}
                            >
                              {t.est_hours}
                            </span>
                          )}
                          <span
                            className="w-16 text-right font-syne text-[13px] font-bold"
                            style={{ color: credits && credits > 1 ? "#EA580C" : "var(--txt)" }}
                          >
                            {credits
                              ? `${credits} credit${credits === 1 ? "" : "s"}`
                              : `$${Number(t.price).toFixed(0)}`}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>

          <ul className="mt-4 flex flex-wrap gap-1.5">
            {PERKS.map((p) => (
              <li
                key={p}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium"
                style={{ background: "rgba(22,163,74,0.08)", color: "#15803D" }}
              >
                <CheckCircle2 size={12} /> {p}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── */

function PlanStrip({ subscription, activeSub, extraCredits, now }: any) {
  if (!subscription) {
    return (
      <div className="flex items-center gap-2 text-[13px]">
        <Sparkles size={15} style={{ color: BLUE, flexShrink: 0 }} />
        <span style={{ color: "var(--txt2)" }}>
          Order regularly? A monthly plan lowers your price per design.
        </span>
        <Link
          href="/client/subscribe"
          className="ml-auto flex-shrink-0 font-semibold no-underline hover:underline"
          style={{ color: BLUE }}
        >
          See plans
        </Link>
      </div>
    );
  }

  const planName = PLAN_CONFIG[subscription.plan]?.label ?? subscription.plan;

  if (!activeSub) {
    const pending = subscription.status === "pending";
    return (
      <div className="flex items-center gap-2 text-[13px]">
        <Clock size={15} style={{ color: "#EA580C", flexShrink: 0 }} />
        <span style={{ color: "var(--txt2)" }}>
          <strong style={{ color: "var(--txt)" }}>{planName} plan</strong> ·{" "}
          {pending ? "waiting for approval" : "cancellation under review"}
        </span>
        <Link
          href="/client/subscribe"
          className="ml-auto flex-shrink-0 font-semibold no-underline hover:underline"
          style={{ color: BLUE }}
        >
          Details
        </Link>
      </div>
    );
  }

  const total =
    Number(activeSub.designs_total) +
    Number(activeSub.designs_rolled_over || 0) +
    Number(extraCredits || 0);
  const left = Math.max(0, total - Number(activeSub.designs_used));
  const pctLeft = total > 0 ? Math.round((left / total) * 100) : 0;
  const low = left <= Math.max(1, Math.round(total * 0.2));
  const renews =
    now && activeSub.current_period_end
      ? new Date(activeSub.current_period_end).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        })
      : null;

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex items-center gap-2 text-[13px]">
        <Crown size={15} style={{ color: "#D97706", flexShrink: 0 }} />
        <strong style={{ color: "var(--txt)" }}>{planName} plan</strong>
        {renews && <span style={{ color: "var(--txt3)" }}>· renews {renews}</span>}
      </div>
      <div className="flex flex-1 items-center gap-3">
        <div
          className="h-1.5 flex-1 overflow-hidden rounded-full"
          style={{ background: "var(--border)" }}
        >
          <div
            className="h-full rounded-full"
            style={{ width: `${pctLeft}%`, background: low ? "#EA580C" : "#16A34A" }}
          />
        </div>
        <span
          className="flex-shrink-0 text-[12.5px] font-semibold"
          style={{ color: low ? "#C2410C" : "var(--txt)" }}
        >
          {left} of {total} credits left
        </span>
        <Link
          href="/client/subscribe"
          className="flex-shrink-0 text-[13px] font-semibold no-underline hover:underline"
          style={{ color: BLUE }}
        >
          {low ? "Add credits" : "Manage"}
        </Link>
      </div>
    </div>
  );
}

function ActionRow({ tint, icon, title, body, cta }: any) {
  const ctaClass =
    "inline-flex flex-shrink-0 items-center gap-1 rounded-lg px-3.5 py-2 text-[12.5px] font-semibold text-white no-underline transition-opacity hover:opacity-90";
  return (
    <div
      className="flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:p-4"
      style={{ background: `${tint}0D`, borderColor: `${tint}40` }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-white"
          style={{ background: tint }}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-[13.5px] font-semibold" style={{ color: "var(--txt)" }}>
            {title}
          </p>
          <p className="mt-0.5 text-[12px]" style={{ color: "var(--txt2)" }}>
            {body}
          </p>
        </div>
      </div>
      {cta.external ? (
        <a
          href={cta.href}
          target="_blank"
          rel="noreferrer"
          className={ctaClass}
          style={{ background: tint }}
        >
          {cta.label} <ArrowUpRight size={13} />
        </a>
      ) : (
        <Link href={cta.href} className={ctaClass} style={{ background: tint }}>
          {cta.label} <ChevronRight size={13} />
        </Link>
      )}
    </div>
  );
}

function OrderRow({ order: o, now }: any) {
  const p = orderProgress(o.status);
  const active = p.step >= 0 && p.step < 3;
  const eta = active && now ? etaLabel(o.sla_deadline, now) : null;
  const tint =
    p.step === -1
      ? "#94A3B8"
      : p.step === 3
        ? "#16A34A"
        : o.status === "revision"
          ? "#7C3AED"
          : BLUE;
  const when = now ? formatRelative(o.delivered_at ?? o.created_at) : null;

  return (
    <li style={{ borderTop: "1px solid var(--border)" }}>
      <Link
        href={`/client/my-orders/${o.id}`}
        className="block px-4 py-3 no-underline transition-colors hover:bg-black/[0.02] sm:px-5"
      >
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="font-mono text-[12px] font-bold" style={{ color: BLUE }}>
                {o.order_number}
              </span>
              <span
                className="rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                style={{ background: `${tint}1A`, color: tint }}
              >
                {p.label}
              </span>
            </span>
            <span className="mt-0.5 block truncate text-[12.5px]" style={{ color: "var(--txt2)" }}>
              {[o.design_name, o.service_tiers?.label].filter(Boolean).join(" · ") || "Order"}
            </span>
          </span>
          <span className="flex-shrink-0 text-right">
            <span className="block font-syne text-[13px] font-bold" style={{ color: "var(--txt)" }}>
              ${Number(o.price ?? 0).toFixed(0)}
            </span>
            <span className="block text-[11px]" style={{ color: eta ? "#C2410C" : "var(--txt3)" }}>
              {eta ?? when ?? "\u00a0"}
            </span>
          </span>
          <ChevronRight size={15} className="flex-shrink-0" style={{ color: "var(--txt3)" }} />
        </div>

        {active && (
          <div className="mt-2.5 grid grid-cols-4 gap-1" aria-label={`Progress: ${p.label}`}>
            {ORDER_STEPS.map((s, i) => (
              <div key={s}>
                <div
                  className="h-1 rounded-full"
                  style={{ background: i <= p.step ? tint : "var(--border)" }}
                />
                <div
                  className="mt-1 hidden text-[10px] sm:block"
                  style={{
                    color: i === p.step ? tint : "var(--txt3)",
                    fontWeight: i === p.step ? 600 : 400,
                  }}
                >
                  {s}
                </div>
              </div>
            ))}
          </div>
        )}
      </Link>
    </li>
  );
}
