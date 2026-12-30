// @ts-nocheck
/**
 * WhatsApp alerts: what gets sent, to whom, and how.
 *
 * Owner alerts go to every number in WHATSAPP_ADMIN_NUMBER (comma separated).
 * Customer updates go only to customers who switched them on themselves
 * (clients.whatsapp_opt_in_at, migration 070). Meta requires that consent.
 *
 * Await these. They used to be fired without awaiting, and a serverless
 * function can be frozen the moment it responds, which drops the message with
 * no error anywhere. Nothing here throws, and each send has a 6 s ceiling, so
 * awaiting one cannot fail or hang the order that triggered it.
 *
 * Template bodies to submit in Meta's WhatsApp Manager (category: Utility)
 * are in docs/WHATSAPP-ALERTS.md.
 */

import { normalisePhone } from "@/lib/channels";
import { isMissingColumn } from "@/lib/db-errors";
import {
  sendWhatsAppTemplate,
  sendWhatsAppText,
  type WhatsAppSendResult,
} from "@/lib/whatsapp/send";

export interface OwnerAlert {
  title: string;
  lines?: (string | null | undefined | false)[];
  /** Portal path to open, e.g. /admin/orders. */
  path?: string;
}

export function ownerNumbers(raw = process.env.WHATSAPP_ADMIN_NUMBER): string[] {
  const all = String(raw ?? "")
    .split(/[,;]/)
    .map((n) => normalisePhone(n))
    .filter(Boolean) as string[];
  return [...new Set(all)];
}

export function formatOwnerAlert(alert: OwnerAlert, baseUrl = process.env.NEXT_PUBLIC_APP_URL) {
  const lines = (alert.lines ?? []).filter(Boolean) as string[];
  const link = alert.path && baseUrl ? `${baseUrl.replace(/\/$/, "")}${alert.path}` : null;
  return {
    text: [`*${alert.title}*`, ...lines, link].filter(Boolean).join("\n"),
    details: [...lines, link].filter(Boolean).join("\n"),
  };
}

export async function alertOwner(alert: OwnerAlert): Promise<{ sent: number; failed: number }> {
  const numbers = ownerNumbers();
  if (!numbers.length) {
    console.error("[whatsapp/alerts] WHATSAPP_ADMIN_NUMBER is not set, no alert for:", alert.title);
    return { sent: 0, failed: 0 };
  }

  const { text, details } = formatOwnerAlert(alert);
  const template = process.env.WHATSAPP_OWNER_TEMPLATE;

  const results = await Promise.all(
    numbers.map(async (to): Promise<WhatsAppSendResult> => {
      try {
        if (template) {
          const res = await sendWhatsAppTemplate(to, template, [alert.title, details]);
          if (res.ok) return res;
        }
        return await sendWhatsAppText(to, text);
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    })
  );
  const sent = results.filter((r) => r.ok).length;
  return { sent, failed: results.length - sent };
}

// ── Customers ───────────────────────────────────────────────

export type CustomerUpdate = "received" | "ready_to_pay" | "ready" | "paid" | "paid_early";

export const CUSTOMER_UPDATE_TEXT: Record<CustomerUpdate, string> = {
  received: "We have your order and our team is on it",
  ready_to_pay: "Your design is ready. Review and pay to download your files",
  ready: "Your files are ready to download",
  paid: "Payment received. Your files are ready to download",
  // Paid at quality check, before release. Do not promise a download yet.
  paid_early: "Payment received, thank you. We will message you when your files are ready",
};

export type CustomerSendOutcome = "sent" | "failed" | "not_opted_in" | "not_configured";

/**
 * Tell a customer about their order.
 *
 * Template only: a customer has rarely messaged us in the last 24 hours, so
 * free-form text would usually be accepted and then silently not delivered.
 */
export async function alertCustomer(
  db: any,
  input: {
    clientId?: string | null;
    name?: string | null;
    orderNumber: string;
    update: CustomerUpdate;
  }
): Promise<CustomerSendOutcome> {
  const template = process.env.WHATSAPP_CUSTOMER_TEMPLATE;
  if (!template || !input.clientId) return "not_configured";

  try {
    const { data, error } = await db
      .from("clients")
      .select("whatsapp_number, whatsapp_opt_in_at")
      .eq("id", input.clientId)
      .maybeSingle();

    if (error) {
      if (isMissingColumn(error)) return "not_configured"; // migration 070 not applied yet
      console.error("[whatsapp/alerts] opt-in lookup failed:", error.message ?? error);
      return "failed";
    }
    const to = normalisePhone(data?.whatsapp_number);
    if (!to || !data?.whatsapp_opt_in_at) return "not_opted_in";

    const first = (input.name ?? "").trim().split(/\s+/)[0] || "there";
    const res = await sendWhatsAppTemplate(to, template, [
      first,
      input.orderNumber,
      CUSTOMER_UPDATE_TEXT[input.update],
    ]);
    return res.ok ? "sent" : "failed";
  } catch (e) {
    console.error("[whatsapp/alerts] customer update failed:", e);
    return "failed";
  }
}
