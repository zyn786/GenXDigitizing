import { PLAN_CONFIG } from "@/lib/plans";
import { formatCurrency, formatDate } from "@/lib/utils";

export interface HistoryEntry {
  id: string;
  title: string;
  detail: string;
  state: string;
  tone: "green" | "amber" | "gray";
}

const REASON: Record<string, string> = {
  too_expensive: "Too expensive",
  not_enough_designs: "Not enough designs",
  found_alternative: "Found an alternative",
  not_using_enough: "Not using it enough",
  poor_quality: "Quality concerns",
  plan_change: "Changed plan",
  request_replaced: "Chose another plan",
  refunded: "Refunded",
  cancelled_by_admin: "Ended by our team",
  rejected_by_admin: "Not approved",
  request_denied: "Not approved",
};

const STATE: Record<string, [string, HistoryEntry["tone"]]> = {
  active: ["Active", "green"],
  pending: ["Waiting", "amber"],
  paused: ["Paused", "amber"],
  cancellation_requested: ["Cancelling", "amber"],
  cancelled: ["Cancelled", "gray"],
  expired: ["Ended", "gray"],
};

const PACK_STATE: Record<string, [string, HistoryEntry["tone"]]> = {
  paid: ["Added", "green"],
  pending: ["Unpaid", "amber"],
  failed: ["Payment failed", "amber"],
};

/** Plans and credit packs a customer has had, newest first. */
export function planHistory(subs: any[], invoices: any[]): HistoryEntry[] {
  const plans = subs.map((s) => {
    const [state, tone] = STATE[s.status] ?? [s.status, "gray" as const];
    // A plan that never started has no start date, so it shows when it was asked for.
    const since =
      s.current_period_start && s.status !== "pending"
        ? `Started ${formatDate(s.current_period_start)}`
        : `Requested ${formatDate(s.created_at)}`;
    const why = s.status === "cancelled" ? REASON[s.cancellation_reason] : null;
    return {
      at: s.created_at,
      entry: {
        id: s.id,
        title: `${PLAN_CONFIG[s.plan]?.label ?? s.plan} plan`,
        detail: [since, why].filter(Boolean).join(" · "),
        state,
        tone,
      },
    };
  });
  const packs = invoices.flatMap((i) => {
    const count = /Extra credits:\s*(\d+)/i.exec(i.notes ?? "")?.[1];
    if (!count) return [];
    const [state, tone] = PACK_STATE[i.status] ?? ["Cancelled", "gray" as const];
    return [
      {
        at: i.created_at,
        entry: {
          id: i.id,
          title: `${count} extra credits`,
          detail: `${formatCurrency(Number(i.amount))} · ${formatDate(i.created_at)}`,
          state,
          tone,
        },
      },
    ];
  });
  return [...plans, ...packs]
    .sort((a, b) => new Date(b.at ?? 0).getTime() - new Date(a.at ?? 0).getTime())
    .map((x) => x.entry);
}
