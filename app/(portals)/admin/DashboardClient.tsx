import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Panel, StatRow, StatusPill } from "@/components/portals/Dash";
import { formatCurrency } from "@/lib/utils";
import type { LeadSummary } from "@/lib/lead-stages";
import type { AttentionReport } from "@/lib/supabase/attention";
import { AttentionPanel } from "./AttentionPanel";
import { WinBackPanel } from "./WinBackPanel";

interface Stats {
  orders_mtd: number;
  orders_prev: number;
  revenue_mtd: number;
  revenue_prev: number;
  active_clients: number;
  open_by_status: Record<string, number>;
  /** One order id per status, to link straight to it when it is the only one. */
  open_example: Record<string, string>;
  avg_rating: number;
  total_reviews: number;
  unpaid_total: number;
  unpaid_count: number;
}

interface Props {
  stats: Stats;
  /** Null when leads could not be loaded. */
  leads: LeadSummary | null;
  recentOrders: any[];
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

function OrderSteps({ counts }: { counts: Record<string, number> }) {
  // Six zeros say nothing. One line says it.
  if (!STEPS.some((s) => counts[s.status])) {
    return (
      <p className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-[13.5px] text-[var(--txt2)] sm:px-5">
        No orders in progress.
        <Link
          href="/admin/orders"
          className="text-[13px] font-semibold text-[#2563EB] no-underline hover:underline"
        >
          All orders
        </Link>
      </p>
    );
  }
  return (
    <Panel
      title="Orders by step"
      link={{ label: "All orders", href: "/admin/orders" }}
      className="mb-5"
    >
      <ol className="grid grid-cols-3 gap-px border-t border-[var(--border)] bg-[var(--border)] xl:grid-cols-6">
        {STEPS.map((s) => {
          const n = counts[s.status] ?? 0;
          const act = s.yours && n > 0;
          return (
            <li key={s.status} className="bg-[var(--surface)]">
              <Link
                href={`/admin/orders?status=${s.status}`}
                className="flex h-full flex-col gap-1.5 px-3 py-3 no-underline transition-colors hover:bg-[var(--elevated)] sm:flex-row sm:items-center sm:gap-3 sm:px-5 sm:py-3.5"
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
                    className="hidden text-[12px] leading-snug sm:block"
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

function RecentOrders({ orders, wide }: { orders: any[]; wide: boolean }) {
  return (
    <Panel
      title="Latest orders"
      link={{ label: "View all", href: "/admin/orders" }}
      className={wide ? "lg:col-span-3" : "lg:col-span-2"}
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
                    {o.order_number}
                    {o.service_tiers?.label && (
                      <span className="hidden sm:inline"> · {o.service_tiers.label}</span>
                    )}
                    {(o.turnaround === "rush" || o.turnaround === "urgent") && (
                      <span className="font-semibold text-[#C2410C]">
                        {o.turnaround === "urgent" ? " · Urgent" : " · Rush"}
                      </span>
                    )}
                  </span>
                </span>
                <span className="flex flex-shrink-0 flex-col-reverse items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <StatusPill status={o.status} />
                  <span className="num text-right text-[13px] font-semibold text-[var(--txt)] sm:w-16">
                    {formatCurrency(Number(o.price ?? 0))}
                  </span>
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
  const stages = STAGES.filter((s) => leads?.byStage[s.key]);
  const max = Math.max(1, ...stages.map((s) => leads?.byStage[s.key] ?? 0));
  return (
    <Panel title="Open leads" link={{ label: "All leads", href: "/admin/leads" }}>
      <div className="px-4 pb-4 sm:px-5">
        {!leads ? (
          <p className="text-[13px] text-[var(--txt2)]">
            Leads could not be loaded. Refresh to try again.
          </p>
        ) : (
          <>
            <ul className="space-y-3">
              {stages.map((s) => (
                <Bar
                  key={s.key}
                  label={s.label}
                  value={leads.byStage[s.key] ?? 0}
                  pct={((leads.byStage[s.key] ?? 0) / max) * 100}
                />
              ))}
            </ul>
            {leads.openValue > 0 && (
              <p className="mt-3 text-[13px] text-[var(--txt2)]">
                Worth {formatCurrency(leads.openValue)} if won
              </p>
            )}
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

export function AdminDashClient({ stats, leads, recentOrders, attention }: Props) {
  // Side panels only when they have something to say. A failed load does.
  const showLeads = !leads || STAGES.some((s) => leads.byStage[s.key]);
  const side = showLeads || attention.winBack.length > 0;
  return (
    <div className="portal-content bg-[var(--bg)]">
      {/* What to do, then where every order is, then how the month is going. */}
      <AttentionPanel
        report={attention}
        orderCounts={stats.open_by_status}
        orderExample={stats.open_example}
      />
      <OrderSteps counts={stats.open_by_status} />

      <StatRow
        className="mb-5"
        stats={[
          {
            label: "Paid this month",
            value: formatCurrency(stats.revenue_mtd, "USD", true),
            sub: `${formatCurrency(stats.revenue_prev, "USD", true)} last month`,
            href: "/admin/invoices",
          },
          {
            label: "Waiting for payment",
            value: formatCurrency(stats.unpaid_total),
            sub: `${stats.unpaid_count} unpaid invoice${stats.unpaid_count === 1 ? "" : "s"}`,
            href: "/admin/invoices?filter=pending",
          },
          {
            label: "Orders this month",
            value: stats.orders_mtd.toLocaleString("en-US"),
            sub: `${stats.orders_prev.toLocaleString("en-US")} last month`,
            href: "/admin/orders",
          },
          {
            label: "Customers",
            value: stats.active_clients.toLocaleString("en-US"),
            sub:
              stats.total_reviews > 0
                ? `rated ${stats.avg_rating} of 5 in ${stats.total_reviews} review${stats.total_reviews === 1 ? "" : "s"}`
                : "no reviews yet",
            href: "/admin/clients",
          },
        ]}
      />

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <RecentOrders orders={recentOrders} wide={!side} />
        {side && (
          <div className="grid items-start gap-5 md:grid-cols-2 lg:grid-cols-1">
            {showLeads && <LeadsPanel leads={leads} />}
            <WinBackPanel customers={attention.winBack} />
          </div>
        )}
      </div>
    </div>
  );
}
