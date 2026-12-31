/**
 * The one way an automatic email leaves the site.
 *
 * Never throws: it resolves to `{ success }`. Callers must `await` it. On a
 * serverless host the process can stop as soon as the response is sent, and an
 * email still in flight at that moment is lost without a trace.
 */
import { randomUUID } from "node:crypto";
import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/server";
import { bareAddress, composeFrom, composeReplyTo } from "@/lib/email/address";
import { htmlToText } from "@/lib/email/layout";
import { logEmailFailure } from "@/lib/email/log";

export interface SendParams {
  to: string | string[];
  subject: string;
  html: string;
  /** Sender address; defaults to RESEND_FROM_EMAIL. */
  from?: string;
  bcc?: string;
  attachments?: { filename: string; content: Buffer }[];
}

export type SendResult = { success: true; id?: string } | { success: false; error: unknown };

const ATTEMPTS = 3;

/** A refused address or a bad key will be refused again. Busy or down may not. */
export function worthRetrying(error: unknown): boolean {
  const status = Number((error as { statusCode?: unknown } | null)?.statusCode);
  return !(status >= 400 && status < 500) || status === 409 || status === 429;
}

export async function sendEmail(params: SendParams): Promise<SendResult> {
  const from = composeFrom(params.from);
  const to = Array.isArray(params.to) ? params.to : [params.to];
  const text = htmlToText(params.html);
  // Same key on every attempt, so a retry after a timeout cannot send twice.
  const idempotencyKey = randomUUID();
  let error: unknown;
  let attempt = 0;

  while (attempt < ATTEMPTS) {
    attempt++;
    try {
      const res = await new Resend(process.env.RESEND_API_KEY).emails.send(
        {
          from,
          to,
          subject: params.subject,
          html: params.html,
          text,
          replyTo: composeReplyTo(),
          bcc: params.bcc,
          attachments: params.attachments,
        },
        { idempotencyKey }
      );
      if (!res.error) {
        await logSent({ to, from, subject: params.subject, text, id: res.data?.id });
        return { success: true, id: res.data?.id };
      }
      error = res.error;
    } catch (e) {
      error = e;
    }
    if (!worthRetrying(error)) break;
    if (attempt < ATTEMPTS) await new Promise((r) => setTimeout(r, 1000 * attempt));
  }

  console.error(`[email] "${params.subject}" not sent after ${attempt} attempt(s):`, error);
  await logEmailFailure({ to, from, subject: params.subject, error, attempts: attempt });
  return { success: false, error };
}

/** Feeds the Sent list in the admin panel. The email is already out: only log. */
async function logSent(m: {
  to: string[];
  from: string;
  subject: string;
  text: string;
  id?: string;
}) {
  try {
    const { error } = await createAdminClient()
      .from("sent_emails")
      .insert({
        to_email: m.to.join(", "),
        from_email: bareAddress(m.from),
        subject: m.subject,
        body: m.text,
        resend_id: m.id ?? null,
      } as any);
    if (error) console.error("[email] sent, but not added to the Sent list:", error.message);
  } catch (e) {
    console.error("[email] sent, but not added to the Sent list:", e);
  }
}
