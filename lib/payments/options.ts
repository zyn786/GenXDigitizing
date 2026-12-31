import { paypalLink } from "./link";
import { isPayPalConfigured } from "./paypal";

export interface PaymentOptions {
  /** PayPal checkout through the API. */
  paypal: boolean;
  /** A plain PayPal link, used when checkout is off. */
  paypalLink: string | null;
  /** Bank, Wise or other transfer details, one per line. Null when not set. */
  manual: string | null;
}

/** The PayPal link set on the admin Subscriptions page, or the default one. */
export async function loadPaypalLink(db: any): Promise<string | null> {
  const { data, error } = await db
    .from("platform_settings")
    .select("value")
    .eq("key", "subscription_payment_link")
    .maybeSingle();
  if (error) console.error("[payments] saved PayPal link:", error.message);
  return paypalLink(data?.value);
}

/**
 * What a customer can pay with right now. Server only. The transfer details
 * come from the environment and not from platform_settings, because that table
 * is readable by anyone with the public key.
 */
export async function paymentOptions(db: any): Promise<PaymentOptions> {
  const manual = process.env.MANUAL_PAYMENT_DETAILS?.replace(/\\n/g, "\n").trim();
  const paypal = isPayPalConfigured();
  return { paypal, paypalLink: paypal ? null : await loadPaypalLink(db), manual: manual || null };
}
