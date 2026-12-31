"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, CircleCheck } from "lucide-react";
import type { AttentionAlert, AttentionReport } from "@/lib/supabase/attention";

/**
 * "To do now", at the top of the admin dashboard.
 *
 * One list, most urgent first, each line naming the action it needs. The same
 * leads and orders used to appear twice, once as a coloured count tile and once
 * as a line below it; the counts are now a single sentence and the list does
 * the work. Zero counts are left out: a wall of zeros trains people to stop
 * reading.
 */

const LEVEL = {
  critical: { text: "#B91C1C", soft: "#FEF2F2", dot: "#DC2626" },
  warning: { text: "#B45309", soft: "#FFFBEB", dot: "#D97706" },
  opportunity: { text: "#1D4ED8", soft: "#EFF3FF", dot: "#2563EB" },
} as const;

/** What to do about each kind of alert, in the words you would say out loud. */
const ACTION: Record<string, string> = {
  "High priority": "Reply",
  "Follow-up": "Follow up",
  "Order risk": "Open order",
  "Needs a person": "Follow up",
  Opportunity: "Say hello",
};

const FIRST = 4;

function plural(n: number, one: string, many = `${one}s`) {
  return n > 0 ? `${n} ${n === 1 ? one : many}` : null;
}

export function AttentionPanel({ report }: { report: AttentionReport }) {
  const { counts, alerts, degraded } = report;
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? alerts : alerts.slice(0, FIRST);

  const summary = [
    plural(counts.unansweredLeads, "lead to answer", "leads to answer"),
    plural(counts.ordersAtRisk, "order near its deadline", "orders near their deadline"),
    plural(counts.quotesAwaitingReply, "quote to chase", "quotes to chase"),
    plural(counts.followUpsDue, "follow-up due", "follow-ups due"),
  ].filter(Boolean);
  const nothing = summary.length === 0 && alerts.length === 0;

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
        <p className="text-[12.5px] text-[var(--txt3)]">
          Today: {counts.newLeadsToday} new lead{counts.newLeadsToday === 1 ? "" : "s"},{" "}
          {counts.deliveredToday} delivered
        </p>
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
          All clear. No one is waiting for a reply and no order is close to its deadline.
        </p>
      )}

      {summary.length > 0 && (
        <p className="border-t border-[var(--border)] px-4 py-2.5 text-[13px] text-[var(--txt2)] sm:px-5">
          {summary.join(", ")}
          {alerts.length === 0 && (
            <Link href="/admin/leads" className="ml-2 font-semibold text-[#2563EB]">
              Open leads
            </Link>
          )}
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
                    <span className="mt-0.5 block truncate text-[12px] text-[var(--txt3)]">
                      {a.detail}
                    </span>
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
