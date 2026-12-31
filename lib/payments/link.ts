/** Used until an admin saves another one on the Subscriptions page. */
const DEFAULT_LINK = "https://py.pl/LIfSPqfXdpxOZxkas36LSA";
const HOSTS = ["py.pl", "paypal.me", "paypal.com"];

function secureUrl(raw: string | null | undefined): URL | null {
  try {
    const url = new URL(raw?.trim() ?? "");
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}
const hostOf = (url: URL) => url.hostname.replace(/^www\./, "");

/** The link, if it points at PayPal over https. */
export function paypalUrl(raw: string | null | undefined): string | null {
  const url = secureUrl(raw);
  return url && HOSTS.includes(hostOf(url)) ? url.href : null;
}

/**
 * The PayPal page customers pay on when PayPal checkout (the API) is off. The
 * link saved by an admin comes first, then PAYPAL_PAYMENT_LINK ("off" hides
 * PayPal), then the built-in one. Payments made here are confirmed by hand.
 */
export function paypalLink(saved?: string | null): string | null {
  return paypalUrl(saved) ?? paypalUrl(process.env.PAYPAL_PAYMENT_LINK?.trim() || DEFAULT_LINK);
}

/** A link pasted on one invoice. Old Payoneer links no longer work for us. */
export function customPayLink(raw: string | null | undefined): string | null {
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  try {
    return /(^|\.)payoneer\.com$/.test(new URL(raw).hostname) ? null : raw;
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
