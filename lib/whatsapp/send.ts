/**
 * Outbound WhatsApp — the one place the business sends a message.
 *
 * Inbound is handled by app/api/webhooks/whatsapp and lib/channels/*. This is
 * the mirror image: a short text pushed to a recipient via the WhatsApp Cloud
 * API (the `messages` endpoint on Graph).
 *
 * Two things gate whether a send actually lands:
 *
 *   1. Credentials — WHATSAPP_ACCESS_TOKEN (a Meta system-user token with the
 *      whatsapp_business_messaging scope) and WHATSAPP_PHONE_NUMBER_ID (the
 *      business number's id). Both fail closed: missing either is a logged
 *      no-op, never a crash.
 *
 *   2. The 24-hour window — free-form text (type: "text") may only be sent to a
 *      number that has messaged the business within the last 24 hours. Outside
 *      that window Meta refuses it with error 131047, often AFTER answering
 *      200, so an "ok" here is not proof of delivery. An approved template
 *      (sendWhatsAppTemplate) has no such window. lib/whatsapp/alerts.ts decides
 *      which one to use.
 */

const GRAPH_VERSION = "v25.0";

export interface WhatsAppSendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
  /**
   * Meta's own error code, when it gave one.
   *
   * Carried out of here so callers can turn 131047 (outside the 24-hour
   * window) or 190 (bad token) into something a person can act on, instead of
   * relaying a provider string. Absent for network faults, which have no code.
   */
  code?: number;
  /** HTTP status, for the same reason. */
  status?: number;
}

/** Give up rather than hold an order or webhook response open on Meta. */
const SEND_TIMEOUT_MS = 6000;

async function postMessage(
  to: string,
  message: Record<string, unknown>
): Promise<WhatsAppSendResult> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    const err = "WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID is not set";
    console.error("[whatsapp/send]", err);
    return { ok: false, error: err };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          ...message,
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      }
    );

    const json = await res.json().catch(() => null);

    if (!res.ok) {
      const err = json?.error?.message ?? `HTTP ${res.status}`;
      const code = typeof json?.error?.code === "number" ? json.error.code : undefined;
      console.error("[whatsapp/send] failed:", code ? `${err} (code ${code})` : err);
      return { ok: false, error: err, code, status: res.status };
    }

    return { ok: true, messageId: json?.messages?.[0]?.id };
  } catch (e) {
    const err = e instanceof Error ? e.message : String(e);
    console.error("[whatsapp/send] error:", err);
    return { ok: false, error: err };
  }
}

export function sendWhatsAppText(to: string, text: string): Promise<WhatsAppSendResult> {
  return postMessage(to, { type: "text", text: { body: text } });
}

/**
 * Meta rejects a template parameter that is empty or contains a newline, a tab
 * or more than four consecutive spaces.
 */
export function templateParam(value: string, max = 600): string {
  const flat = value
    .replace(/\s*\n+\s*/g, " · ")
    .replace(/\s+/g, " ")
    .trim();
  return (flat.length > max ? `${flat.slice(0, max - 1)}…` : flat) || "-";
}

/** Send an approved template whose body has `params.length` variables. */
export function sendWhatsAppTemplate(
  to: string,
  template: string,
  params: string[]
): Promise<WhatsAppSendResult> {
  return postMessage(to, {
    type: "template",
    template: {
      name: template,
      language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "en_US" },
      components: [
        {
          type: "body",
          parameters: params.map((p) => ({ type: "text", text: templateParam(p) })),
        },
      ],
    },
  });
}
