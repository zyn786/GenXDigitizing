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

/**
 * What a customer can pay with right now. Server only. The transfer details
 * come from the environment and not from platform_settings, because that table
 * is readable by anyone with the public key.
 */
export function paymentOptions(): PaymentOptions {
  const manual = process.env.MANUAL_PAYMENT_DETAILS?.replace(/\\n/g, "\n").trim();
  const paypal = isPayPalConfigured();
  return { paypal, paypalLink: paypal ? null : paypalLink(), manual: manual || null };
}
