import { INACTIVE_CLIENT_DAYS } from "@/lib/lead-timing";

/** After an email, leave a customer alone for this long before suggesting them again. */
export const WIN_BACK_REST_DAYS = 30;
const DAY = 86_400_000;

export interface WinBackCustomer {
  clientId: string;
  name: string;
  daysSince: number;
  orders: number;
  spent: number;
}

interface ClientRow {
  id: string;
  company_name?: string | null;
  ltv?: number | string | null;
  users?: { full_name?: string | null; email?: string | null } | null;
  orders?: { created_at: string; status?: string | null }[] | null;
}

/** sent_emails.to_email holds one address or a comma-separated list. */
export function emailedAddresses(rows: { to_email?: string | null }[]): Set<string> {
  return new Set(
    rows
      .flatMap((r) => (r.to_email ?? "").split(","))
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

/**
 * Past customers worth an email: they have ordered before, not recently, can be
 * reached, and have not just been emailed. Input order is kept.
 */
export function customersToWinBack(
  clients: ClientRow[],
  emailed: Set<string>,
  now: number
): WinBackCustomer[] {
  const out: WinBackCustomer[] = [];
  for (const c of clients) {
    const email = c.users?.email?.trim().toLowerCase();
    const dates = (c.orders ?? [])
      .filter((o) => o.status !== "cancelled" && o.status !== "refunded")
      .map((o) => new Date(o.created_at).getTime())
      .filter(Number.isFinite);
    if (!email || emailed.has(email) || dates.length === 0) continue;
    const daysSince = Math.floor((now - Math.max(...dates)) / DAY);
    if (daysSince < INACTIVE_CLIENT_DAYS) continue;
    out.push({
      clientId: c.id,
      name: c.company_name || c.users?.full_name || "Unnamed customer",
      daysSince,
      orders: dates.length,
      spent: Number(c.ltv ?? 0),
    });
  }
  return out;
}

/** A starting point the admin reads and edits. Nothing is sent on its own. */
export function winBackDraft(fullName?: string | null): { subject: string; message: string } {
  const first = fullName?.trim().split(/\s+/)[0];
  return {
    subject: "Have a new design to digitize?",
    message: [
      first ? `Hi ${first},` : "Hi,",
      "Thank you for ordering from GenX Digitizing. If you have a new logo or design coming up, reply to this email with the artwork and tell us the size and where it will go. We will send you a price before any work starts.",
      "GenX Digitizing",
    ].join("\n\n"),
  };
}
