"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, CircleCheck } from "lucide-react";
import type { AttentionAlert, AttentionReport } from "@/lib/supabase/attention";

/**
 * "To do now", at the top of the admin dashboard.
 *
 * Only jobs someone is waiting on, most urgent first, each naming the action it
 * needs. Past customers to email are in their own panel: ten of those used to
 * fill this list and bury the real work.
 */

const LEVEL = {
  critical: { text: "#B91C1C", soft: "#FEF2F2", dot: "#DC2626" },
  warning: { text: "#B45309", soft: "#FFFBEB", dot: "#D97706" },
} as const;

/** What to do about each kind of alert, in the words you would say out loud. */
const ACTION: Record<string, string> = {
  Message: "Reply",
  "High priority": "Reply",
  Payment: "Check payment",
  Email: "See why",
  "Follow-up": "Follow up",
  "Order risk": "Open order",
  "Needs a person": "Follow up",
  Assign: "Assign",
  Check: "Check",
  Send: "Send",
};

const FIRST = 5;

/** Order steps that wait on the admin, not on a designer. */
const WAITING_ON_YOU = [
  {
    status: "submitted",
    kind: "Assign",
    one: "new order needs",
    many: "new orders need",
    end: "a designer",
  },
  {
    status: "review",
    kind: "Check",
    one: "finished design is",
    many: "finished designs are",
    end: "ready to check",
  },
  {
    status: "approved",
    kind: "Send",
    one: "checked order is",
    many: "checked orders are",
    end: "ready to send",
  },
];

export function AttentionPanel({
  report,
  orderCounts,
  orderExample,
}: {
  report: AttentionReport;
  orderCounts: Record<string, number>;
  orderExample: Record<string, string>;
}) {
  const { counts, degraded } = report;
  const orderJobs: AttentionAlert[] = WAITING_ON_YOU.filter((w) => orderCounts[w.status] > 0).map(
    (w) => ({
      id: `step-${w.status}`,
      level: "warning",
      kind: w.kind,
      title: `${orderCounts[w.status]} ${orderCounts[w.status] === 1 ? w.one : w.many} ${w.end}`,
      detail: "",
      href:
        orderCounts[w.status] === 1
          ? `/admin/orders/${orderExample[w.status]}`
          : `/admin/orders?status=${w.status}`,
    })
  );
  const alerts = [
    ...report.alerts.filter((a) => a.level === "critical"),
    ...orderJobs,
    ...report.alerts.filter((a) => a.level !== "critical"),
  ];
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? alerts : alerts.slice(0, FIRST);

  const nothing = alerts.length === 0;
  const today = [
    counts.newLeadsToday > 0 &&
      `${counts.newLeadsToday} new lead${counts.newLeadsToday === 1 ? "" : "s"}`,
    counts.deliveredToday > 0 && `${counts.deliveredToday} delivered`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <section
      className="mb-5 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"
      aria-labelledby="attention-heading"
    >
      <div className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 sm:px-5">
        <h2
          id="attention-heading"
          className="font-syne text-[15px] font-bold leading-snug text-[var(--txt)]"
        >
          To do now
        </h2>
        {today && <p className="text-[12.5px] text-[var(--txt2)]">Today: {today}</p>}
      </div>

      {degraded && (
        <p
          role="status"
          className="border-t border-[var(--border)] px-4 py-3 text-[13px] sm:px-5"
          style={{ background: LEVEL.warning.soft, color: LEVEL.warning.text }}
        >
          Some of this list could not be loaded, so it may be missing items. Refresh to try again. (
          {degraded})
        </p>
      )}

      {nothing && !degraded && (
        <p className="flex items-center gap-2.5 border-t border-[var(--border)] px-4 py-4 text-[13.5px] text-[var(--txt2)] sm:px-5">
          <CircleCheck size={18} className="flex-shrink-0 text-[#16A34A]" aria-hidden="true" />
          Nothing is waiting on you.
        </p>
      )}

      {visible.length > 0 && (
        <ul>
          {visible.map((a: AttentionAlert) => {
            const c = LEVEL[a.level];
            return (
              <li key={a.id} className="border-t border-[var(--border)]">
                <Link
                  href={a.href}
                  className="flex items-center gap-3 px-4 py-3 no-underline transition-colors hover:bg-[var(--elevated)] sm:px-5"
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 flex-shrink-0 rounded-full"
                    style={{ background: c.dot }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-semibold leading-snug text-[var(--txt)]">
                      {a.title}
                    </span>
                    {a.detail && (
                      <span className="mt-0.5 block truncate text-[12.5px] text-[var(--txt2)]">
                        {a.detail}
                      </span>
                    )}
                  </span>
                  <span
                    className="inline-flex flex-shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg py-1.5 pl-3 pr-2 text-[12.5px] font-semibold"
                    style={{ background: c.soft, color: c.text }}
                  >
                    {ACTION[a.kind] ?? "Open"} <ChevronRight size={14} aria-hidden="true" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {alerts.length > FIRST && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="block w-full border-t border-[var(--border)] px-4 py-3 text-left text-[13px] font-semibold text-[#2563EB] transition-colors hover:bg-[var(--elevated)] sm:px-5"
        >
          {showAll ? "Show fewer" : `Show all ${alerts.length}`}
        </button>
      )}
    </section>
  );
}
