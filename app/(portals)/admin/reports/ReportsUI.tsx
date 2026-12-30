// @ts-nocheck
"use client";

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Panel, StatRow } from "@/components/portals/Dash";
import { formatCurrency, clientName } from "@/lib/utils";
import { formatDuration, type FunnelReport } from "@/lib/analytics";

const txt = "var(--txt)",
  txt2 = "var(--txt2)",
  txt3 = "var(--txt3)";

interface Props {
  monthly: { month: string; revenue: number; orders: number }[];
  breakdown: { label: string; count: number; revenue: number; pct: number }[];
  designers: any[];
  topClients: any[];
  totalRevenue: number;
  totalOrders: number;
  avgValue: number;
  /** Null when migration 052 has not been applied — the panel says so rather than showing zeros. */
  funnel: FunnelReport | null;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) {
    return null;
  }
  return (
    <div
      style={{
        background: "var(--elevated)",
        border: "1px solid var(--border2)",
        borderRadius: 10,
        padding: "8px 14px",
        fontSize: 12,
        boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
      }}
    >
      <p style={{ color: txt2, marginBottom: 4, fontWeight: 600 }}>{label}</p>
      {payload.map((p: any) => (
        <p
          key={p.name}
          style={{ color: p.color ?? "#3B82F6", fontWeight: 700, fontFamily: "Syne,sans-serif" }}
        >
          {p.name === "revenue" ? formatCurrency(p.value) : `${p.value} orders`}
        </p>
      ))}
    </div>
  );
};

export function AdminReportsUI({
  monthly,
  breakdown,
  designers,
  topClients,
  totalRevenue,
  totalOrders,
  avgValue,
  funnel,
}: Props) {
  const maxRevenue = Math.max(...monthly.map((m) => m.revenue), 1);

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <StatRow
        className="mb-5"
        stats={[
          { label: "Revenue this year", value: formatCurrency(totalRevenue, "USD", true) },
          { label: "Orders", value: String(totalOrders) },
          { label: "Average order", value: formatCurrency(avgValue) },
          {
            label: "Leads won",
            value: funnel && funnel.leadToWon.pct !== null ? `${funnel.leadToWon.pct}%` : "—",
          },
        ]}
      />

      {/* Monthly revenue bar chart */}
      <div
        className="mb-4 rounded-xl p-4 sm:p-5"
        style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
      >
        <h3 className="mb-4 font-syne text-sm font-bold" style={{ color: txt }}>
          Revenue by month, {new Date().getFullYear()}
        </h3>
        {totalRevenue === 0 ? (
          <div className="py-8 text-center opacity-40">
            <p className="text-sm" style={{ color: txt3 }}>
              No revenue data yet — appears as orders are paid
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={monthly} barSize={24}>
              <XAxis
                dataKey="month"
                tick={{ fill: txt3, fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: txt3, fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => (v === 0 ? "$0" : formatCurrency(v, "USD", true))}
                width={55}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "var(--border)" }} />
              <Bar dataKey="revenue" radius={[6, 6, 0, 0]}>
                {monthly.map((m, i) => (
                  <Cell key={i} fill={m.revenue === maxRevenue ? "url(#barGrad)" : "#D1D5DB"} />
                ))}
              </Bar>
              <defs>
                <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3B82F6" />
                  <stop offset="100%" stopColor="#3B82F6" />
                </linearGradient>
              </defs>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Panel title="Revenue by service">
          <Bars
            empty="No orders yet"
            rows={breakdown.slice(0, 6).map((s) => ({
              key: s.label,
              label: s.label,
              note: `${s.count} order${s.count === 1 ? "" : "s"}`,
              value: s.revenue,
            }))}
          />
        </Panel>
        <Panel title="Top clients" link={{ label: "All clients", href: "/admin/clients" }}>
          <Bars
            empty="No clients yet"
            rows={topClients.map((c: any) => ({
              key: c.id,
              label: clientName(c),
              note: c.tier === "vip" ? "VIP" : "",
              value: Number(c.ltv),
            }))}
          />
        </Panel>

        <Panel title="From lead to sale" link={{ label: "Leads", href: "/admin/leads" }}>
          {funnel ? (
            <Rows
              rows={[
                ["Leads", funnel.totals.leads],
                ["Answered", funnel.totals.contacted],
                ["Sent a quote", funnel.totals.quotesSent],
                ["Won", funnel.totals.won],
                ["Lost", funnel.totals.lost],
                ["Typical time to first reply", formatDuration(funnel.timeToFirstContact)],
                ["Typical time from quote to sale", formatDuration(funnel.quoteToWon)],
              ]}
            />
          ) : (
            <Empty>Nothing yet. This fills in as leads are added and moved.</Empty>
          )}
        </Panel>

        <Panel title="Designers" link={{ label: "All designers", href: "/admin/designers" }}>
          {designers.length === 0 ? (
            <Empty>No designers yet</Empty>
          ) : (
            <div className="overflow-x-auto border-t border-[var(--border)]">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    {["Name", "Done", "Hours", "Sent back", "Rating"].map((h, i) => (
                      <th
                        key={h}
                        className={`whitespace-nowrap border-b border-[var(--border)] px-3 py-2.5 text-[12.5px] font-medium text-[var(--txt2)] first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5 ${i ? "text-right" : "text-left"}`}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {designers.map((d: any) => (
                    <tr key={d.id} className="num text-[var(--txt)]">
                      <td className="px-3 py-2.5 pl-4 font-medium sm:pl-5">
                        {d.users?.full_name ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right">{d.completed_orders ?? 0}</td>
                      <td className="px-3 py-2.5 text-right">
                        {Number(d.avg_turnaround_h ?? 0).toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {Number(d.revision_rate ?? 0).toFixed(0)}%
                      </td>
                      <td className="px-3 py-2.5 pr-4 text-right sm:pr-5">
                        {Number(d.avg_rating) > 0 ? Number(d.avg_rating).toFixed(1) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-t border-[var(--border)] px-4 py-8 text-center text-sm text-[var(--txt2)]">
      {children}
    </p>
  );
}

function Rows({ rows }: { rows: [string, string | number][] }) {
  return (
    <dl className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 px-4 py-2.5 text-sm sm:px-5">
          <dt className="text-[var(--txt2)]">{label}</dt>
          <dd className="num font-semibold text-[var(--txt)]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Named amounts, each with a bar measured against the largest. */
function Bars({
  rows,
  empty,
}: {
  rows: { key: string; label: string; note: string; value: number }[];
  empty: string;
}) {
  if (rows.length === 0) return <Empty>{empty}</Empty>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-3.5 px-4 pb-5 pt-1 sm:px-5">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium text-[var(--txt)]">
              {r.label}
              {r.note && <span className="ml-2 font-normal text-[var(--txt2)]">{r.note}</span>}
            </span>
            <span className="num font-semibold text-[var(--txt)]">{formatCurrency(r.value)}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
            <div
              className="h-full rounded-full bg-[#2563EB]"
              style={{ width: `${Math.round((r.value / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
