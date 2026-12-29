/**
 * One-time extra-credit packs. The single source of truth for both the
 * subscribe page and /api/subscriptions/extra-credits.
 *
 * The API used to take `credits` and `amount` from the request body, and once
 * the invoice was marked paid, app/api/invoices/[id]/status granted whatever
 * credit count its notes said. So "1000 credits for $1" was one fetch away.
 * The server now accepts only a pack size and prices it from this list.
 */
export interface CreditPack {
  count: number;
  price: number;
  icon: string;
  label: string;
  popular?: boolean;
  bestValue?: boolean;
}

export const CREDIT_PACKS: readonly CreditPack[] = [
  { count: 5, price: 25, icon: "⚡", label: "Starter Pack" },
  { count: 10, price: 45, icon: "🔥", label: "Value Pack", popular: true },
  { count: 25, price: 99, icon: "💎", label: "Pro Pack", bestValue: true },
];

export function findCreditPack(credits: unknown): CreditPack | null {
  const n = Number(credits);
  return CREDIT_PACKS.find((p) => p.count === n) ?? null;
}
