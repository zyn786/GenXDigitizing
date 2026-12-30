/**
 * Customer-facing view of where an order is. Internal statuses are folded
 * into four steps a customer understands; staff-only distinctions
 * (assigned vs in_progress, review vs approved) are hidden.
 */
export const ORDER_STEPS = ["Received", "Designing", "Quality check", "Delivered"] as const;

export interface OrderProgress {
  /** 0-3 into ORDER_STEPS, or -1 for a cancelled/refunded order. */
  step: number;
  label: string;
}

export function orderProgress(status: string): OrderProgress {
  switch (status) {
    case "submitted":
      return { step: 0, label: "Received" };
    case "assigned":
    case "in_progress":
      return { step: 1, label: "Designing" };
    case "revision":
      return { step: 1, label: "Revising" };
    case "review":
    case "approved":
      return { step: 2, label: "Quality check" };
    case "delivered":
      return { step: 3, label: "Delivered" };
    case "refunded":
      return { step: -1, label: "Refunded" };
    case "cancelled":
      return { step: -1, label: "Cancelled" };
    default:
      return { step: 0, label: status };
  }
}

/**
 * Short "when will it be ready" text from the SLA deadline. A missed
 * deadline reads "Finishing up" rather than "Overdue": the team is alerted
 * separately, and the customer only needs to know it is nearly there.
 */
export function etaLabel(
  deadline: string | null | undefined,
  now: number = Date.now()
): string | null {
  if (!deadline) return null;
  const t = new Date(deadline).getTime();
  if (!Number.isFinite(t)) return null;
  const ms = t - now;
  if (ms <= 0) return "Finishing up";
  const h = Math.ceil(ms / 3_600_000);
  if (h < 24) return `Due in ${h}h`;
  return `Due ${new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}
