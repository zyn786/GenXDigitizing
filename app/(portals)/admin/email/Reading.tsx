"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { BTN, Tag } from "@/components/portals/ListTools";
import { bareAddress, isAllowedSender } from "@/lib/email/address";
import { buildQuoteHtml, toHtmlBody } from "@/lib/email-text";
import type { Conversation, MailMessage, SentMail } from "@/lib/email/mailbox";
import { cn } from "@/lib/utils";
import { AttachmentChips } from "./Attachments";
import { Writer } from "./Compose";
import { sendMail, type AttachFile } from "./mail-actions";
import { MessageBody, type FullBody } from "./MessageBody";

/** Times are shown in the reader's time zone, which the server does not know. */
export function When({ iso, long }: { iso: string; long?: boolean }) {
  const [text, setText] = useState("");
  useEffect(() => {
    const d = new Date(iso);
    const now = new Date();
    const time: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
    const day: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
    if (d.getFullYear() !== now.getFullYear()) day.year = "numeric";
    setText(
      d.toLocaleString(
        "en-US",
        long ? { ...day, ...time } : d.toDateString() === now.toDateString() ? time : day
      )
    );
  }, [iso, long]);
  return (
    <time dateTime={iso} className="num flex-shrink-0 text-[12.5px] text-[var(--txt2)]">
      {text}
    </time>
  );
}

function Header({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-shrink-0 flex-wrap items-start gap-x-3 gap-y-2 border-b border-[var(--border)] px-4 py-3 sm:px-5">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to the list"
        className={cn(BTN, "lg:hidden")}
      >
        <ArrowLeft size={16} aria-hidden="true" />
      </button>
      <h2
        style={{ fontFamily: "Inter, sans-serif" }}
        className="min-w-0 flex-1 basis-52 break-words pt-1.5 text-[17px] font-bold leading-snug text-[var(--txt)]"
      >
        {title}
      </h2>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Body({ body }: { body?: FullBody | "failed" }) {
  if (body === "failed") {
    return (
      <p className="text-sm text-[#B91C1C]">Could not load this email. Close it and open again.</p>
    );
  }
  if (!body) {
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--txt2)]">
        <Loader2 size={14} aria-hidden="true" className="animate-spin" /> Loading
      </p>
    );
  }
  return <MessageBody body={body} />;
}

export type Bodies = Record<string, FullBody | "failed">;
export interface ReplyDraft {
  text: string;
  files: AttachFile[];
}

export function ConversationView({
  thread,
  bodies,
  draft,
  onDraft,
  onBack,
  onUnread,
  onSent,
}: {
  thread: Conversation;
  bodies: Bodies;
  draft: ReplyDraft;
  onDraft: (change: (draft: ReplyDraft) => ReplyDraft) => void;
  onBack: () => void;
  onUnread: () => void;
  onSent: (message: MailMessage, body: string) => void;
}) {
  const [opened, setOpened] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const newest = thread.messages[thread.messages.length - 1];
  const target = [...thread.messages].reverse().find((m) => m.direction === "in") ?? newest;
  const to = bareAddress(target.direction === "in" ? target.from_email : target.to_email);
  // Our own notices arrive in this inbox too. Answering one writes to ourselves.
  const ownNotice = isAllowedSender(to);
  const unattended = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster)/.test(to);

  async function reply() {
    const original = bodies[target.id];
    if (!original || original === "failed") {
      toast.error("The email you are answering has not loaded yet. Try again in a moment.");
      return;
    }
    const subject = /^re:/i.test(target.subject) ? target.subject : `Re: ${target.subject}`;
    const message =
      toHtmlBody(draft.text.trim()) + buildQuoteHtml({ ...target, ...original } as any);
    setSending(true);
    const sent = await sendMail({
      to,
      from: thread.replyFrom,
      subject,
      text: draft.text,
      message,
      files: draft.files,
      inReplyTo: target.message_id ?? undefined,
      references: [target.references, target.message_id].filter(Boolean).join(" ") || undefined,
      threadId: thread.id,
    });
    setSending(false);
    if (!sent) return;
    toast.success(`Reply sent to ${to}`);
    onSent(
      {
        id: sent.id,
        direction: "out",
        at: new Date().toISOString(),
        from_email: thread.replyFrom,
        to_email: to,
        subject,
        excerpt: draft.text.trim().slice(0, 200),
        attachments_meta: sent.attachments,
      },
      message
    );
  }

  return (
    <>
      <Header title={thread.subject} onBack={onBack}>
        {thread.clientId && (
          <Link href={`/admin/clients?client=${thread.clientId}`} className={BTN}>
            See customer
          </Link>
        )}
        <button type="button" onClick={onUnread} className={BTN}>
          Mark unread
        </button>
      </Header>

      <ol className="flex-1 divide-y divide-[var(--border)] lg:min-h-0 lg:overflow-y-auto">
        {thread.messages.map((m) => {
          const last = m === newest;
          const open = last || opened.includes(m.id);
          const ours = m.direction === "out";
          const title = (
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words text-sm font-semibold text-[var(--txt)]">
                {ours ? "You" : m.sender_name || m.from_email}
              </span>
              <When iso={m.at} long />
            </span>
          );
          return (
            <li key={m.id} className={cn("px-4 py-4 sm:px-5", ours && "bg-[#F8FAFF]")}>
              {last ? (
                title
              ) : (
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() =>
                    setOpened((o) => (open ? o.filter((x) => x !== m.id) : [...o, m.id]))
                  }
                  className="block w-full text-left"
                >
                  {title}
                  {!open && (
                    <span className="mt-0.5 block truncate text-[13px] text-[var(--txt2)]">
                      {m.excerpt}
                    </span>
                  )}
                </button>
              )}
              {open && (
                <>
                  <p className="mb-3 break-words text-[12.5px] text-[var(--txt2)]">
                    {ours ? `To ${m.to_email}` : `${bareAddress(m.from_email)}, to ${m.to_email}`}
                    {m.cc_emails ? `, copy to ${m.cc_emails}` : ""}
                  </p>
                  <Body body={bodies[m.id]} />
                  <AttachmentChips message={m} />
                </>
              )}
            </li>
          );
        })}
      </ol>

      <div className="flex-shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-5">
        {ownNotice ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 basis-60 text-[13px] text-[var(--txt2)]">
              <strong className="block text-[var(--txt)]">
                This is a notice from our website.
              </strong>
              An answer would come back to us and not reach the customer. Write to them on the
              order.
            </p>
            <Link href="/admin/orders" className={BTN}>
              See orders
            </Link>
          </div>
        ) : (
          <>
            <p className="mb-2 break-words text-[12.5px] text-[var(--txt2)]">
              Reply to {to}, from {thread.replyFrom}
              {unattended && (
                <strong className="block text-[#B45309]">
                  This sender probably does not read replies.
                </strong>
              )}
            </p>
            <Writer
              label="Write your reply"
              rows={4}
              text={draft.text}
              onText={(text) => onDraft((d) => ({ ...d, text }))}
              files={draft.files}
              onFiles={(change) => onDraft((d) => ({ ...d, files: change(d.files) }))}
              sending={sending}
              onSend={reply}
            />
          </>
        )}
      </div>
    </>
  );
}

export function DeliveryTag({ mail }: { mail: SentMail }) {
  if (mail.delivery === "bounced") return <Tag tone="red">Did not arrive</Tag>;
  if (mail.delivery === "delivered") return <Tag tone="green">Delivered</Tag>;
  return null;
}

export function SentView({
  mail,
  body,
  onBack,
  onWrite,
}: {
  mail: SentMail;
  body?: FullBody | "failed";
  onBack: () => void;
  onWrite: () => void;
}) {
  return (
    <>
      <Header title={mail.subject || "(no subject)"} onBack={onBack}>
        <button type="button" onClick={onWrite} className={BTN}>
          Write to them
        </button>
      </Header>
      <div className="flex-1 px-4 py-4 sm:px-5 lg:min-h-0 lg:overflow-y-auto">
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-[var(--txt2)]">
          <span className="min-w-0 break-words">To {mail.to_email}</span>
          <When iso={mail.at} long />
          {mail.automatic && <Tag>Automatic</Tag>}
          <DeliveryTag mail={mail} />
        </div>
        <Body body={body} />
        <AttachmentChips message={mail} />
      </div>
    </>
  );
}
