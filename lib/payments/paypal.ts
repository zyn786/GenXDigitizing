/**
 * PayPal checkout over the Orders v2 REST API. Server only, no SDK.
 *
 * The amount always comes from our invoice, never the browser, and the invoice
 * id travels with the payment as `custom_id`, so both the return page and the
 * webhook can find it without storing anything.
 */

const base = () =>
  process.env.PAYPAL_ENV === "sandbox"
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com";

export function isPayPalConfigured(): boolean {
  return Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);
}

export class PayPalError extends Error {
  constructor(
    message: string,
    readonly issue?: string
  ) {
    super(message);
  }
}

let cached: { token: string; key: string; expires: number } | null = null;

async function accessToken(): Promise<string> {
  const id = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!id || !secret) throw new PayPalError("PayPal is not configured");
  const key = `${base()}|${id}`;
  if (cached && cached.key === key && cached.expires > Date.now()) return cached.token;

  const res = await fetch(`${base()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.access_token) {
    throw new PayPalError(
      `PayPal sign-in failed (${res.status}). Check the client ID, secret and PAYPAL_ENV.`
    );
  }
  cached = {
    token: json.access_token,
    key,
    expires: Date.now() + Math.max(0, Number(json.expires_in ?? 0) - 120) * 1000,
  };
  return cached.token;
}

async function call(
  path: string,
  init: { method: string; body?: unknown; requestId?: string }
): Promise<any> {
  const res = await fetch(`${base()}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(init.requestId ? { "PayPal-Request-Id": init.requestId } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const issue = json?.details?.[0]?.issue ?? json?.name;
    console.error(
      "[paypal]",
      init.method,
      path.replace(/[A-Z0-9]{12,}/g, "…"),
      res.status,
      issue,
      json?.debug_id
    );
    throw new PayPalError(
      json?.details?.[0]?.description ?? json?.message ?? `PayPal error ${res.status}`,
      issue
    );
  }
  return json;
}

export async function createPayPalOrder(input: {
  invoiceId: string;
  invoiceNumber: string;
  description: string;
  amount: number;
  currency: string;
  returnUrl: string;
  cancelUrl: string;
}): Promise<string> {
  const order = await call("/v2/checkout/orders", {
    method: "POST",
    body: {
      intent: "CAPTURE",
      purchase_units: [
        {
          custom_id: input.invoiceId,
          description: `${input.invoiceNumber} ${input.description}`.slice(0, 127),
          amount: { currency_code: input.currency, value: input.amount.toFixed(2) },
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: "GenX Digitizing",
            shipping_preference: "NO_SHIPPING",
            user_action: "PAY_NOW",
            payment_method_preference: "IMMEDIATE_PAYMENT_REQUIRED",
            return_url: input.returnUrl,
            cancel_url: input.cancelUrl,
          },
        },
      },
    },
  });
  const link = order?.links?.find(
    (l: any) => l.rel === "payer-action" || l.rel === "approve"
  )?.href;
  if (!link) throw new PayPalError("PayPal did not return a checkout link");
  return link;
}

export interface PayPalCapture {
  id: string;
  status: string;
  invoiceId: string | null;
  amount: string;
  currency: string;
}

export function readCapture(capture: any, fallbackInvoiceId?: string | null): PayPalCapture {
  return {
    id: String(capture?.id ?? ""),
    status: String(capture?.status ?? ""),
    invoiceId: capture?.custom_id ?? fallbackInvoiceId ?? null,
    amount: String(capture?.amount?.value ?? ""),
    currency: String(capture?.amount?.currency_code ?? ""),
  };
}

export async function getPayPalOrder(orderId: string) {
  const order = await call(`/v2/checkout/orders/${encodeURIComponent(orderId)}`, { method: "GET" });
  const unit = order?.purchase_units?.[0];
  const captured = unit?.payments?.captures?.[0];
  return {
    status: String(order?.status ?? ""),
    invoiceId: (unit?.custom_id as string | undefined) ?? null,
    amount: String(unit?.amount?.value ?? ""),
    currency: String(unit?.amount?.currency_code ?? ""),
    capture: captured ? readCapture(captured, unit?.custom_id) : null,
  };
}

/** COMPLETED, PARTIALLY_REFUNDED or REFUNDED. PayPal adds up partial refunds for us. */
export async function getCaptureStatus(captureId: string): Promise<string> {
  const capture = await call(`/v2/payments/captures/${encodeURIComponent(captureId)}`, {
    method: "GET",
  });
  return String(capture?.status ?? "");
}

export async function capturePayPalOrder(orderId: string): Promise<PayPalCapture | null> {
  try {
    const order = await call(`/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
      method: "POST",
      body: {},
      // Same id on a retry, so a dropped response cannot charge twice.
      requestId: `capture-${orderId}`,
    });
    const unit = order?.purchase_units?.[0];
    const capture = unit?.payments?.captures?.[0];
    return capture ? readCapture(capture, unit?.custom_id) : null;
  } catch (e) {
    // The webhook and the return page race; whichever is second lands here.
    if (e instanceof PayPalError && e.issue === "ORDER_ALREADY_CAPTURED") {
      return (await getPayPalOrder(orderId)).capture;
    }
    throw e;
  }
}

/** Ask PayPal whether this delivery is really theirs. Fails closed. */
export async function verifyPayPalWebhook(headers: Headers, event: unknown): Promise<boolean> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  const h = (n: string) => headers.get(`paypal-${n}`);
  if (!webhookId || !isPayPalConfigured()) return false;
  if (!h("transmission-id") || !h("transmission-sig") || !h("transmission-time")) return false;
  const res = await call("/v1/notifications/verify-webhook-signature", {
    method: "POST",
    body: {
      auth_algo: h("auth-algo"),
      cert_url: h("cert-url"),
      transmission_id: h("transmission-id"),
      transmission_sig: h("transmission-sig"),
      transmission_time: h("transmission-time"),
      webhook_id: webhookId,
      webhook_event: event,
    },
  });
  return res?.verification_status === "SUCCESS";
}
