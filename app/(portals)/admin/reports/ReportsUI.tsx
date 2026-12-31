import type { ReactNode } from "react";
import { Panel, StatRow } from "@/components/portals/Dash";
import { cn, formatCurrency } from "@/lib/utils";
import type { FunnelReport } from "@/lib/analytics";
import { chartTop, type SalesReport, type Share } from "@/lib/sales-report";

interface Props {
  /** Each is null when it could not be read. The page says so and never shows a zero. */
  sales: SalesReport | null;
  orders: number | null;
  funnel: FunnelReport | null;
  designers: {
    id: string;
    name: string;
    done: number;
    hours: number;
    sentBack: number;
    rating: number;
  }[];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const FAILED = "This could not be loaded. Reload the page to try again.";

export function AdminReportsUI({ sales, orders, funnel, designers }: Props) {
  const month = sales?.months.at(-1);
  const leads = funnel?.totals;

  return (
    <div className="portal-content" style={{ background: "var(--bg)" }}>
      <div className="mx-auto w-full max-w-[1100px] space-y-4">
        <StatRow
          stats={[
            {
              label: "Revenue",
              value: sales ? formatCurrency(sales.revenue) : "—",
              sub: month ? `${formatCurrency(month.revenue)} in ${month.label}` : undefined,
              href: "/admin/invoices",
            },
            {
              label: "Orders",
              value: orders === null ? "—" : String(orders),
              sub: "Without cancelled ones",
              href: "/admin/orders",
            },
            {
              label: "Average payment",
              value: sales?.payments ? formatCurrency(sales.average) : "—",
              sub: sales ? plural(sales.payments, "payment") : undefined,
            },
            {
              label: "Leads won",
              value: leads?.leads ? `${leads.won} of ${leads.leads}` : "—",
              sub: "Since the start",
              href: "/admin/leads",
            },
          ]}
        />

        <Panel title="Revenue by month">
          {!sales ? (
            <Empty>{FAILED}</Empty>
          ) : sales.revenue === 0 ? (
            <Empty>No payments in the last 12 months</Empty>
          ) : (
            <MonthChart months={sales.months} />
          )}
        </Panel>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <Panel title="Best clients" link={{ label: "All clients", href: "/admin/clients" }}>
            <Shares rows={sales?.clients} total={sales?.revenue ?? 0} />
          </Panel>

          <div className="space-y-4">
            <Panel title="Revenue by service">
              <Shares rows={sales?.services} total={sales?.revenue ?? 0} />
            </Panel>
            <Panel title="From lead to sale" link={{ label: "Leads", href: "/admin/leads" }}>
              {!funnel ? (
                <Empty>{FAILED}</Empty>
              ) : funnel.totals.leads === 0 ? (
                <Empty>Nothing yet. This fills in as leads come in.</Empty>
              ) : (
                <Funnel funnel={funnel} />
              )}
            </Panel>
          </div>
        </div>

        <Panel title="Designers" link={{ label: "All designers", href: "/admin/designers" }}>
          {designers.length === 0 ? (
            <Empty>No designers yet</Empty>
          ) : (
            <table className="w-full border-collapse border-t border-[var(--border)] text-sm">
              <thead>
                <tr className="text-[12.5px] text-[var(--txt2)]">
                  {["Name", "Finished", "Hours each", "Sent back", "Rating"].map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={cn(
                        "border-b border-[var(--border)] px-2 py-2.5 align-bottom font-medium first:pl-4 last:pr-4 sm:px-3 sm:first:pl-5 sm:last:pr-5",
                        i ? "text-right" : "text-left"
                      )}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {designers.map((d) => (
                  <tr key={d.id} className="num text-[var(--txt)]">
                    <th
                      scope="row"
                      className="break-words py-3 pl-4 pr-2 text-left font-medium sm:pl-5"
                    >
                      {d.name}
                    </th>
                    <td className="px-2 py-3 text-right sm:px-3">{d.done}</td>
                    <td className="px-2 py-3 text-right sm:px-3">
                      {d.hours > 0 ? d.hours.toFixed(1) : "—"}
                    </td>
                    <td className="px-2 py-3 text-right sm:px-3">{d.sentBack.toFixed(0)}%</td>
                    <td className="py-3 pl-2 pr-4 text-right sm:pr-5">
                      {d.rating > 0 ? d.rating.toFixed(1) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="border-t border-[var(--border)] px-4 py-8 text-center text-sm text-[var(--txt2)]">
      {children}
    </p>
  );
}

/** Twelve columns. Hover, tap or tab to one for its amount. */
function MonthChart({ months }: { months: SalesReport["months"] }) {
  const largest = Math.max(...months.map((m) => m.revenue));
  const top = chartTop(largest);
  const best = months.findIndex((m) => m.revenue === largest);
  return (
    <div className="px-4 pb-4 pt-6 sm:px-5">
      <div className="flex gap-2 sm:gap-3">
        <div
          aria-hidden="true"
          className="num flex h-[180px] flex-col justify-between text-right text-[12px] leading-none text-[var(--txt2)]"
        >
          {[top, top / 2, 0].map((v) => (
            <span key={v} className="first:-translate-y-1/2 last:translate-y-1/2">
              {formatCurrency(v, "USD", v >= 10_000)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 flex h-[180px] flex-col justify-between"
          >
            {[0, 1, 2].map((i) => (
              <span key={i} className="block h-px bg-[var(--border)]" />
            ))}
          </div>
          <ol className="relative flex">
            {months.map((m, i) => (
              <li
                key={m.key}
                tabIndex={0}
                aria-label={`${m.label} ${m.year}: ${formatCurrency(m.revenue)}, ${plural(m.count, "payment")}`}
                className="group relative min-w-0 flex-1 rounded-md outline-offset-2"
              >
                <div className="flex h-[180px] items-end justify-center rounded-t-md transition-colors group-hover:bg-[var(--elevated)]">
                  <div
                    className="relative w-3/5 max-w-[24px] rounded-t bg-[#2563EB]"
                    style={{
                      height: m.revenue ? `max(3px, ${(m.revenue / top) * 100}%)` : 0,
                    }}
                  >
                    {i === best && (
                      <span className="num absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-[12px] font-semibold text-[var(--txt)] group-hover:opacity-0 group-focus:opacity-0">
                        {formatCurrency(m.revenue, "USD", m.revenue >= 1000)}
                      </span>
                    )}
                  </div>
                </div>
                <p
                  aria-hidden="true"
                  className="mt-2 text-center text-[11px] leading-tight text-[var(--txt2)] sm:text-[12.5px]"
                >
                  {m.label}
                  {(i === 0 || m.label === "Jan") && (
                    <span className="-mx-2 block whitespace-nowrap">{m.year}</span>
                  )}
                </p>
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap rounded-lg border border-[var(--border2)] bg-[var(--surface)] px-3 py-2 text-[12.5px] text-[var(--txt2)] shadow-md group-hover:block group-focus:block",
                    i < 3 ? "left-0" : i > 8 ? "right-0" : "left-1/2 -translate-x-1/2"
                  )}
                >
                  <span className="num block text-sm font-bold text-[var(--txt)]">
                    {formatCurrency(m.revenue)}
                  </span>
                  {m.label} {m.year}, {plural(m.count, "payment")}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

/** Amounts with a bar for their part of the total. The rest are added together. */
function Shares({ rows, total }: { rows?: Share[]; total: number }) {
  if (!rows) return <Empty>{FAILED}</Empty>;
  if (rows.length === 0) return <Empty>No payments in the last 12 months</Empty>;
  const shown = rows.slice(0, rows.length > 8 ? 7 : 8);
  const rest = rows.slice(shown.length);
  const list = rest.length
    ? [
        ...shown,
        {
          key: "rest",
          label: `${rest.length} more`,
          count: rest.reduce((n, r) => n + r.count, 0),
          value: rest.reduce((n, r) => n + r.value, 0),
        },
      ]
    : shown;
  return (
    <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
      {list.map((r: Share) => (
        <li key={r.key} className="px-4 py-3 sm:px-5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium text-[var(--txt)]">
              {r.label}
              <span className="ml-2 text-[12.5px] font-normal text-[var(--txt2)]">
                {[r.vip && "VIP", plural(r.count, "payment")].filter(Boolean).join(", ")}
              </span>
            </span>
            <span className="num flex-shrink-0 font-semibold text-[var(--txt)]">
              {formatCurrency(r.value)}
            </span>
          </div>
          <Bar part={r.value} of={total} />
        </li>
      ))}
    </ul>
  );
}

function Bar({ part, of }: { part: number; of: number }) {
  return (
    <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
      <div
        className="h-full rounded-full bg-[#2563EB]"
        style={{ width: `${of ? Math.min(100, (part / of) * 100) : 0}%` }}
      />
    </div>
  );
}

function Funnel({ funnel }: { funnel: FunnelReport }) {
  const { leads, contacted, quotesSent, won, lost } = funnel.totals;
  const steps: [string, number][] = [
    ["Leads", leads],
    ["Answered", contacted],
    ...(quotesSent ? [["Got a quote", quotesSent] as [string, number]] : []),
    ["Won", won],
  ];
  const times: [string, string][] = [];
  const hours = (n: number) => `${n} ${n === 1 ? "hour" : "hours"}`;
  if (funnel.timeToFirstContact.medianHours !== null)
    times.push(["Usual time to first reply", hours(funnel.timeToFirstContact.medianHours)]);
  if (funnel.quoteToWon.medianHours !== null)
    times.push(["Usual time from quote to sale", hours(funnel.quoteToWon.medianHours)]);
  return (
    <>
      <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
        {steps.map(([label, n]) => (
          <li key={label} className="px-4 py-3 sm:px-5">
            <div className="flex justify-between gap-3 text-sm">
              <span className="font-medium text-[var(--txt)]">{label}</span>
              <span className="num font-semibold text-[var(--txt)]">{n}</span>
            </div>
            <Bar part={n} of={leads} />
          </li>
        ))}
      </ul>
      <dl className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
        {[["Lost", lost], ["Still open", leads - won - lost], ...times].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-4 py-2.5 text-sm sm:px-5">
            <dt className="text-[var(--txt2)]">{label}</dt>
            <dd className="num font-semibold text-[var(--txt)]">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
