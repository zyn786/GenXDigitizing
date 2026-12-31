import { clientName } from "@/lib/utils";

export interface PaidInvoice {
  amount: number | string;
  paid_at: string | null;
  client_id: string | null;
  clients?: {
    company_name?: string | null;
    tier?: string | null;
    users?: { full_name?: string | null; email?: string | null } | null;
  } | null;
  orders?: { service_tiers?: { label?: string | null } | null } | null;
}

export interface Share {
  key: string;
  label: string;
  /** How many payments make up the amount. */
  count: number;
  value: number;
  vip?: boolean;
}

export interface SalesReport {
  months: { key: string; label: string; year: number; revenue: number; count: number }[];
  revenue: number;
  payments: number;
  average: number;
  services: Share[];
  clients: Share[];
}

/** First moment of the month 11 months before this one: 12 months in all. */
export function reportStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
}

/**
 * The last 12 months of money received. The months, the services and the
 * clients are all added up from the same payments, so they agree with the total.
 *
 * Months are UTC, so the result does not depend on where it is computed.
 */
export function buildSalesReport(invoices: PaidInvoice[], now: Date): SalesReport {
  const start = reportStart(now);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    return {
      key: d.toISOString().slice(0, 7),
      label: d.toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
      year: d.getUTCFullYear(),
      revenue: 0,
      count: 0,
    };
  });
  const byMonth = new Map(months.map((m) => [m.key, m]));
  const services = new Map<string, Share>();
  const clients = new Map<string, Share>();
  const add = (map: Map<string, Share>, share: Omit<Share, "count">) => {
    const known = map.get(share.key);
    if (known) {
      known.count++;
      known.value += share.value;
    } else map.set(share.key, { ...share, count: 1 });
  };

  let revenue = 0;
  let payments = 0;
  for (const inv of invoices) {
    const month = inv.paid_at && byMonth.get(new Date(inv.paid_at).toISOString().slice(0, 7));
    const value = Number(inv.amount) || 0;
    // A free order is not a sale. Counting it would pull the average down.
    if (!month || value <= 0) continue;
    revenue += value;
    payments++;
    month.revenue += value;
    month.count++;
    const service = inv.orders?.service_tiers?.label || "Plans and other";
    add(services, { key: service, label: service, value });
    add(clients, {
      key: inv.client_id ?? "none",
      label: clientName(inv.clients),
      value,
      vip: inv.clients?.tier === "vip",
    });
  }

  const largest = (map: Map<string, Share>) => [...map.values()].sort((a, b) => b.value - a.value);
  return {
    months,
    revenue,
    payments,
    average: payments ? revenue / payments : 0,
    services: largest(services),
    clients: largest(clients),
  };
}

/** A round number at or above the largest value, for the top of a chart. */
export function chartTop(largest: number): number {
  if (largest <= 0) return 10;
  const unit = 10 ** Math.floor(Math.log10(largest));
  const step = [1, 2, 3, 4, 5, 6, 8, 10].find((s) => s * unit >= largest) ?? 10;
  return Math.max(step * unit, 2);
}
