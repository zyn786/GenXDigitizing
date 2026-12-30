/**
 * The PayPal page customers pay on when PayPal checkout (the API) is off.
 * PAYPAL_PAYMENT_LINK replaces it without a code change; set it to "off" to
 * hide PayPal. Payments made here are confirmed by hand.
 */
const DEFAULT_LINK = "https://py.pl/LIfSPqfXdpxOZxkas36LSA";
const HOSTS = ["py.pl", "paypal.me", "paypal.com"];

export function paypalLink(): string | null {
  const raw = process.env.PAYPAL_PAYMENT_LINK?.trim() || DEFAULT_LINK;
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, "");
    return url.protocol === "https:" && HOSTS.includes(host) ? url.href : null;
  } catch {
    return null;
  }
}

/** A paypal.me link can carry the amount. Other PayPal links cannot. */
export function linkForAmount(link: string, amount: number, currency: string | null): string {
  const url = new URL(link);
  const name = url.pathname.split("/").filter(Boolean);
  if (url.hostname.replace(/^www\./, "") !== "paypal.me" || name.length !== 1) return link;
  return `https://paypal.me/${name[0]}/${amount.toFixed(2)}${currency ?? "USD"}`;
}
