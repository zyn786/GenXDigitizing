/**
 * How an invoice was paid.
 *
 * Stored in the existing `invoices.payoneer_ref` text column as
 * "<method>:<reference>", so PayPal and manual payments work without a schema
 * change. The column name is history: rows written before this hold a bare
 * payment id from a service we no longer use, and read as "Other".
 */
export const PAYMENT_METHODS = {
  paypal: "PayPal",
  bank: "Bank transfer",
  wise: "Wise",
  cash: "Cash",
  other: "Other",
} as const;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;

/** What an admin can record by hand. PayPal checkout records itself; a PayPal link does not. */
export const MANUAL_METHODS: PaymentMethod[] = ["paypal", "bank", "wise", "cash", "other"];

export function encodePayment(method: PaymentMethod, reference?: string | null): string {
  return `${method}:${String(reference ?? "")
    .trim()
    .slice(0, 120)}`;
}

export function decodePayment(
  stored: string | null | undefined
): { label: string; reference: string } | null {
  if (!stored) return null;
  const [head, ...rest] = stored.split(":");
  if (head in PAYMENT_METHODS) {
    return { label: PAYMENT_METHODS[head as PaymentMethod], reference: rest.join(":") };
  }
  return { label: PAYMENT_METHODS.other, reference: rest.length ? rest.join(":") : stored };
}

/**
 * Customer-typed text that ends up in `invoices.notes`. Credit packs are
 * granted by reading "Extra credits: N design credits" out of those notes, so
 * the colon and line breaks must not survive.
 */
export function cleanReference(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[^\p{L}\p{N} .#/_-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export const REPORTED = "Customer reports payment sent";
export function reportedPayment(notes: string | null | undefined): string | null {
  const line = (notes ?? "").split("\n").find((l) => l.startsWith(REPORTED));
  return line ? line.slice(REPORTED.length).replace(/^\s*[-,]\s*/, "") : null;
}
