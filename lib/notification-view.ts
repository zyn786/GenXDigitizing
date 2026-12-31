import type { Notification } from "@/types";

/**
 * How stored notifications are shown. Old ones keep the words they were saved
 * with, so the plain wording is applied here and not in the database.
 */

export interface Notice extends Notification {
  /** Every stored notification behind this line, newest first. */
  ids: string[];
}

const DEADLINE = /^SLA (OVERDUE|Urgent|Warning) — (.+)$/i;

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function deadlineText(body: string): string {
  const hours = parseFloat(body);
  const alone = /UNASSIGNED/.test(body) ? " No designer yet." : "";
  if (!Number.isFinite(hours)) return body;
  if (/overdue/i.test(body)) {
    const late =
      hours < 1
        ? "Just passed the deadline."
        : hours < 48
          ? `${count(Math.round(hours), "hour")} past the deadline.`
          : `${count(Math.round(hours / 24), "day")} past the deadline.`;
    return late + alone;
  }
  return (
    (hours < 1 ? "Less than an hour left." : `About ${count(Math.round(hours), "hour")} left.`) +
    alone
  );
}

/** The words to show for one stored notification. */
export function noticeText(n: Pick<Notification, "title" | "body">): {
  title: string;
  body: string;
} {
  const title = n.title || "Notification";
  const body = n.body || "";

  const deadline = DEADLINE.exec(title);
  if (deadline) {
    const late = deadline[1].toUpperCase() === "OVERDUE";
    return { title: `${late ? "Late" : "Due soon"}: ${deadline[2]}`, body: deadlineText(body) };
  }
  if (title.startsWith("Payment link needed — ")) {
    return {
      title: title.replace("Payment link needed — ", "Waiting for payment: "),
      body: "Order delivered. The client pays from their Invoices page.",
    };
  }
  return {
    title: title.replace("QA Submission — ", "Ready to check: ").replace(" — ", ": "),
    body: body.replace(/(\d+) file\(s\)/g, (_, k) => count(Number(k), "file")),
  };
}

/**
 * One line per late order instead of one per reminder. The newest reminder is
 * shown, and the line stays unread while any reminder behind it is unread.
 */
export function groupNotices(list: Notification[]): Notice[] {
  const out: Notice[] = [];
  const byOrder = new Map<string, Notice>();
  for (const n of list) {
    const order = DEADLINE.exec(n.title || "")?.[2];
    const first = order ? byOrder.get(order) : undefined;
    if (first) {
      first.ids.push(n.id);
      first.is_read = first.is_read && n.is_read;
      continue;
    }
    const notice = { ...n, ids: [n.id] };
    if (order) byOrder.set(order, notice);
    out.push(notice);
  }
  return out;
}

/** "Today", "Yesterday" or the date, for the headings between days. */
export function dayLabel(date: string, now = new Date()): string {
  const day = new Date(date);
  if (Number.isNaN(day.getTime())) return "Earlier";
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const ago = Math.round((start(now) - start(day)) / 86_400_000);
  if (ago <= 0) return "Today";
  if (ago === 1) return "Yesterday";
  return day.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    ...(day.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  });
}
