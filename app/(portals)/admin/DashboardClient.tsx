import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Panel, StatRow, StatusPill } from "@/components/portals/Dash";
import { formatCurrency } from "@/lib/utils";
import type { LeadSummary } from "@/lib/lead-stages";
import type { AttentionReport } from "@/lib/supabase/attention";
import { AttentionPanel } from "./AttentionPanel";

interface Stats {
  orders_mtd: number;
  orders_prev: number;
  revenue_mtd: number;
  revenue_prev: number;
  active_clients: number;
  open_by_status: Record<string, number>;
  avg_rating: number;
  total_reviews: number;
  weekly: { day: string; orders: number }[];
}

interface Props {
  stats: Stats;
  /** Null when leads could not be loaded. */
  leads: LeadSummary | null;
  recentOrders: any[];
  breakdown: { label: string; count: number; pct: number }[];
  attention: AttentionReport;
}

/** The path an order takes, in order, named by what staff do at each step. */
const STEPS = [
  { status: "submitted", label: "New", hint: "Assign a designer", yours: true },
  { status: "assigned", label: "Assigned", hint: "Not started yet", yours: false },
  { status: "in_progress", label: "Being made", hint: "With the designer", yours: false },
  { status: "review", label: "To check", hint: "Check the file", yours: true },
  { status: "revision", label: "Changes", hint: "Designer is fixing", yours: false },
  { status: "approved", label: "Ready", hint: "Send to customer", yours: true },
] as const;

function pctDelta(curr: number, prev: number) {
  if (!prev) return null;
  return Math.round(((curr - prev) / prev) * 100);
}

function OrderSteps({ counts }: { counts: Record<string, number> }) {
  return (
    <Panel
      title="Orders by step"
      link={{ label: "All orders", href: "/admin/orders" }}
      className="mb-5"
    >
      <ol className="grid grid-cols-2 gap-px border-t border-[var(--border)] bg-[var(--border)] sm:grid-cols-3 xl:grid-cols-6">
        {STEPS.map((s) => {
          const n = counts[s.status] ?? 0;
          const act = s.yours && n > 0;
          return (
            <li key={s.status} className="bg-[var(--surface)]">
              <Link
                href={`/admin/orders?status=${s.status}`}
                className="flex h-full items-center gap-3 px-4 py-3.5 no-underline transition-colors hover:bg-[var(--elevated)] sm:px-5"
              >
                <span
                  className="num min-w-[1.5rem] text-2xl font-bold leading-none"
                  style={{ color: act ? "#C2410C" : n ? "var(--txt)" : "var(--txt3)" }}
                >
                  {n}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-[var(--txt)]">
                    {s.label}
                  </span>
                  <span
                    className="block text-[12px] leading-snug"
                    style={{ color: act ? "#C2410C" : "var(--txt3)" }}
                  >
                    {s.hint}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

function RecentOrders({ orders }: { orders: any[] }) {
  return (
    <Panel
      title="Latest orders"
      link={{ label: "View all", href: "/admin/orders" }}
      className="lg:col-span-2"
    >
      {orders.length === 0 ? (
        <p className="border-t border-[var(--border)] px-5 py-10 text-center text-[13px] text-[var(--txt3)]">
          No orders yet. New orders appear here as soon as they come in.
        </p>
      ) : (
        <ul>
          {orders.map((o) => (
            <li key={o.id} className="border-t border-[var(--border)]">
              <Link
                href={`/admin/orders/${o.id}`}
                className="flex items-center gap-3 px-4 py-3 no-underline transition-colors hover:bg-[var(--elevated)] sm:px-5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-[var(--txt)]">
                    {o.clients?.company_name || o.clients?.users?.full_name || "Unnamed customer"}
                  </span>
                  <span className="block truncate text-[12px] text-[var(--txt3)]">
                    {[o.order_number, o.service_tiers?.label].filter(Boolean).join(" · ")}
                    {(o.turnaround === "rush" || o.turnaround === "urgent") && (
                      <span className="font-semibold text-[#C2410C]">
                        {o.turnaround === "urgent" ? " · Urgent" : " · Rush"}
                      </span>
                    )}
                  </span>
                </span>
                <StatusPill status={o.status} />
                <span className="num hidden w-16 flex-shrink-0 text-right text-[13px] font-semibold text-[var(--txt)] sm:block">
                  {formatCurrency(Number(o.price ?? 0))}
                </span>
                <ChevronRight
                  size={15}
                  aria-hidden="true"
                  className="flex-shrink-0 text-[var(--txt3)]"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const STAGES = [
  { key: "lead", label: "New" },
  { key: "contacted", label: "Contacted" },
  { key: "quote_sent", label: "Quote sent" },
  { key: "negotiation", label: "Negotiating" },
] as const;

function LeadsPanel({ leads }: { leads: LeadSummary | null }) {
  const max = Math.max(1, ...STAGES.map((s) => leads?.byStage[s.key] ?? 0));
  return (
    <Panel title="Open leads" link={{ label: "Open board", href: "/admin/leads" }}>
      <div className="px-4 pb-4 sm:px-5">
        {!leads ? (
          <p className="text-[13px] text-[var(--txt3)]">
            Leads could not be loaded. Refresh to try again.
          </p>
        ) : (
          <>
            <p className="mb-3 text-[12.5px] text-[var(--txt2)]">
              {[
                `${leads.open} open`,
                leads.openValue > 0 && `worth ${formatCurrency(leads.openValue)}`,
                `${leads.newThisWeek} new this week`,
                leads.winRate !== null && `${leads.winRate}% won`,
              ]
                .filter(Boolean)
                .join(", ")}
            </p>
            <ul className="space-y-3">
              {STAGES.map((s) => (
                <Bar
                  key={s.key}
                  label={s.label}
                  value={leads.byStage[s.key] ?? 0}
                  pct={((leads.byStage[s.key] ?? 0) / max) * 100}
                />
              ))}
            </ul>
          </>
        )}
      </div>
    </Panel>
  );
}

function Bar({ label, value, pct }: { label: string; value: number; pct: number }) {
  return (
    <li>
      <div className="mb-1 flex justify-between gap-3 text-[13px]">
        <span className="truncate text-[var(--txt2)]">{label}</span>
        <span className="num font-semibold text-[var(--txt)]">{value}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--elevated2)]">
        <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${pct}%` }} />
      </div>
    </li>
  );
}

function WeekChart({ weekly }: { weekly: Stats["weekly"] }) {
  const max = Math.max(...weekly.map((d) => d.orders), 1);
  const total = weekly.reduce((s, d) => s + d.orders, 0);
  return (
    <Panel title="Orders this week">
      <div className="px-4 pb-4 sm:px-5">
        <p className="mb-3 text-[12.5px] text-[var(--txt2)]">{total} in the last 7 days</p>
        <ul className="flex items-end gap-2">
          {weekly.map((d, i) => {
            const today = i === weekly.length - 1;
            return (
              <li key={d.day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="num text-[12px] font-semibold text-[var(--txt2)]">{d.orders}</span>
                <span
                  aria-hidden="true"
                  className="w-full rounded-sm"
                  style={{
                    height: Math.max(3, Math.round((d.orders / max) * 72)),
                    background: today ? "#2563EB" : "var(--elevated2)",
                  }}
                />
                <span className="text-[12px] text-[var(--txt3)]">{today ? "Today" : d.day}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </Panel>
  );
}

export function AdminDashClient({ stats, leads, recentOrders, breakdown, attention }: Props) {
  return (
    <div className="portal-content bg-[var(--bg)]">
      {/* What to do, then where every order is, then how the month is going. */}
      <AttentionPanel report={attention} />
      <OrderSteps counts={stats.open_by_status} />

      <StatRow
        className="mb-5"
        stats={[
          {
            label: "Paid this month",
            value: formatCurrency(stats.revenue_mtd, "USD", true),
            delta: pctDelta(stats.revenue_mtd, stats.revenue_prev),
            sub: `${formatCurrency(stats.revenue_prev, "USD", true)} last month`,
            href: "/admin/invoices",
          },
          {
            label: "Orders this month",
            value: stats.orders_mtd.toLocaleString("en-US"),
            delta: pctDelta(stats.orders_mtd, stats.orders_prev),
            sub: `${stats.orders_prev.toLocaleString("en-US")} last month`,
            href: "/admin/orders",
          },
          {
            label: "Customers",
            value: stats.active_clients.toLocaleString("en-US"),
            sub: "registered",
            href: "/admin/clients",
          },
          {
            label: "Rating",
            value: stats.avg_rating > 0 ? `${stats.avg_rating} / 5` : "None yet",
            sub: `${stats.total_reviews} review${stats.total_reviews === 1 ? "" : "s"}`,
            href: "/admin/reviews",
          },
        ]}
      />

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <RecentOrders orders={recentOrders} />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
          <LeadsPanel leads={leads} />
          <WeekChart weekly={stats.weekly} />
          <Panel title="Popular services" link={{ label: "Reports", href: "/admin/reports" }}>
            <div className="px-4 pb-4 sm:px-5">
              {breakdown.length === 0 ? (
                <p className="text-[13px] text-[var(--txt3)]">No orders in the last 30 days.</p>
              ) : (
                <ul className="space-y-3">
                  {breakdown.map((s) => (
                    <Bar key={s.label} label={s.label} value={s.count} pct={s.pct} />
                  ))}
                </ul>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
