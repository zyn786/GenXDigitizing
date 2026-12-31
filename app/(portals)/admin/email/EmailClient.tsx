"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Paperclip, PenLine, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  BTN,
  BTN_PRIMARY,
  EmptyNote,
  FilterTabs,
  SearchBox,
  Tag,
} from "@/components/portals/ListTools";
import { isAllowedSender } from "@/lib/email/address";
import type { Box, Conversation, Mailbox, MailMessage, SentMail } from "@/lib/email/mailbox";
import { cn } from "@/lib/utils";
import { parseAttachments } from "./Attachments";
import { blankEmail, Compose, type NewEmail } from "./Compose";
import { FailedEmails, type FailedEmail } from "./FailedEmails";
import {
  ConversationView,
  DeliveryTag,
  SentView,
  When,
  type Bodies,
  type ReplyDraft,
} from "./Reading";

const EMPTY: Record<Box, [string, string]> = {
  inbox: ["No emails yet", "New emails from customers appear here."],
  customers: ["No emails from customers", "Emails from people with an order appear here."],
  unread: ["Nothing unread", "You have read every email."],
  replies: ["No replies yet", "When a customer answers an email you sent, it appears here."],
  automatic: [
    "No automatic emails",
    "Reports and newsletters appear here, away from your customers.",
  ],
  sent: ["No sent emails", "Emails you or the website send appear here."],
};

type Open =
  | { kind: "thread"; item: Conversation }
  | { kind: "sent"; item: SentMail }
  | { kind: "new" };

const isBlank = (m: NewEmail) =>
  !m.to.trim() && !m.subject.trim() && !m.text.trim() && !m.files.length;
const noDraft: ReplyDraft = { text: "", files: [] };

export function EmailClient({
  mailbox,
  failures,
  draft,
}: {
  mailbox: Mailbox;
  failures: FailedEmail[];
  /** Opens a new email, filled in and ready to edit. */
  draft?: { to: string; subject: string; message: string };
}) {
  const { box, conversations, sent } = mailbox;
  const router = useRouter();
  const [loading, startTx] = useTransition();
  const [search, setSearch] = useState(mailbox.q);
  const [open, setOpen] = useState<Open | null>(draft ? { kind: "new" } : null);
  const [mail, setMail] = useState(() =>
    blankEmail(draft && { to: draft.to, subject: draft.subject, text: draft.message })
  );
  // One draft for each conversation, so text never moves to another customer.
  const [replies, setReplies] = useState<Record<string, ReplyDraft>>({});
  const [bodies, setBodies] = useState<Bodies>({});
  // Read marks made here, until the server list catches up.
  const [read, setRead] = useState<Record<string, boolean>>({});
  const [checking, setChecking] = useState(false);
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The tab and search asked for last. The list may still be loading them, so
  // the next choice builds on these and not on what is on screen.
  const wanted = useRef({ box, q: mailbox.q });
  const [tab, setTab] = useState(box);
  const asked = useRef(new Set<string>());
  const marked = useRef("");

  useEffect(() => setRead({}), [mailbox]);
  useEffect(() => {
    wanted.current = { box, q: mailbox.q };
    setTab(box);
    if (!typing.current) setSearch(mailbox.q);
  }, [box, mailbox.q]);
  useEffect(() => () => clearTimeout(typing.current), []);

  /* The open conversation follows the list, but stays when it leaves the list,
     as an unread one does once it is read. */
  let thread: Conversation | null = null;
  if (open?.kind === "thread") {
    const fresh = conversations.find((c) => c.id === open.item.id);
    thread = fresh && fresh.messages.length >= open.item.messages.length ? fresh : open.item;
  }
  const isUnread = (c: Conversation) => (read[c.id] === undefined ? c.unread > 0 : !read[c.id]);
  const unread =
    mailbox.unread +
    (box === "automatic"
      ? 0
      : conversations.reduce((n, c) => n + Number(isUnread(c)) - Number(c.unread > 0), 0));

  function go(next: { box?: Box; q?: string; page?: number }) {
    const params = new URLSearchParams();
    const to = { ...wanted.current, page: 1, ...next };
    wanted.current = { box: to.box, q: to.q };
    setTab(to.box);
    if (to.box !== "inbox") params.set("box", to.box);
    if (to.q) params.set("q", to.q);
    if (to.page > 1) params.set("page", String(to.page));
    const query = params.toString();
    startTx(() => router.push(`/admin/email${query ? `?${query}` : ""}`, { scroll: false }));
  }

  function onSearch(value: string) {
    setSearch(value);
    clearTimeout(typing.current);
    typing.current = setTimeout(() => {
      typing.current = undefined;
      go({ q: value.trim() });
    }, 400);
  }

  /* ── Full messages, fetched when opened ── */
  async function loadBodies(messages: MailMessage[]) {
    const need = messages.filter((m) => !asked.current.has(m.id));
    if (need.length === 0) return;
    need.forEach((m) => asked.current.add(m.id));
    const ids = (d: string) => need.filter((m) => m.direction === d).map((m) => m.id);
    try {
      const res = await fetch("/api/admin/email/bodies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ in: ids("in"), out: ids("out") }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setBodies((b) => ({ ...b, ...data.in, ...data.out }));
    } catch {
      need.forEach((m) => asked.current.delete(m.id));
      setBodies((b) => ({ ...b, ...Object.fromEntries(need.map((m) => [m.id, "failed"])) }));
    }
  }

  async function markRead(id: string, isRead: boolean) {
    setRead((r) => ({ ...r, [id]: isRead }));
    const res = await fetch("/api/admin/email/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ threadId: id, is_read: isRead }),
    }).catch(() => null);
    if (res?.ok) startTx(() => router.refresh());
    else toast.error("Could not save the read mark.");
  }

  const threadKey = thread ? `${thread.id}:${thread.messages.length}` : "";
  useEffect(() => {
    if (!thread) {
      marked.current = "";
      return;
    }
    void loadBodies(thread.messages);
    // Once for each new message, also one that arrives while it is open.
    if (isUnread(thread) && marked.current !== threadKey) {
      marked.current = threadKey;
      void markRead(thread.id, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadKey]);

  function openSent(item: SentMail) {
    setOpen({ kind: "sent", item });
    void loadBodies([item]);
  }

  async function markAllRead() {
    const res = await fetch("/api/admin/email/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    }).catch(() => null);
    if (!res?.ok) {
      toast.error("Could not mark them as read. Try again.");
      return;
    }
    toast.success("All emails marked as read");
    startTx(() => router.refresh());
  }

  /* ── New mail ── */
  async function checkMail(quiet: boolean) {
    setChecking(true);
    const res = await fetch("/api/admin/email/sync", { method: "POST" }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setChecking(false);
    if (!res?.ok || !data || data.error) {
      if (!quiet) toast.error(`Could not check for new emails. ${data?.error ?? ""}`);
      return;
    }
    if (data.imported > 0) {
      toast.success(data.imported === 1 ? "1 new email" : `${data.imported} new emails`);
      startTx(() => router.refresh());
    } else if (!quiet) toast.success("No new emails");
  }
  // Check when the page opens, so a reply is not missed when the webhook is down.
  const checked = useRef(false);
  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    void checkMail(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Drafts ── */
  const unsent = !isBlank(mail) || Object.values(replies).some((r) => r.text.trim());
  useEffect(() => {
    if (!unsent) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsent]);

  function write(over?: Partial<NewEmail>) {
    if (over) {
      if (!isBlank(mail)) toast("Your unsent email was replaced", undo(mail));
      setMail(blankEmail(over));
    }
    setOpen({ kind: "new" });
  }
  const undo = (old: NewEmail) => ({
    action: {
      label: "Undo",
      onClick: () => {
        setMail(old);
        setOpen({ kind: "new" });
      },
    },
  });
  function discard() {
    if (!isBlank(mail)) toast("Email discarded", undo(mail));
    setMail(blankEmail());
    setOpen(null);
  }

  const rows = box === "sent" ? sent.length : conversations.length;
  const pages = Math.max(1, Math.ceil(mailbox.total / mailbox.pageSize));
  const rowClass = (active: boolean) =>
    cn(
      "block w-full border-l-[3px] px-4 py-3 text-left transition-colors",
      active ? "border-l-[#2563EB] bg-[#EFF4FF]" : "border-l-transparent hover:bg-[var(--elevated)]"
    );

  return (
    <div
      className="portal-content lg:flex lg:flex-col lg:!overflow-hidden"
      style={{ background: "var(--bg)" }}
    >
      <div className={cn("flex-shrink-0 lg:block", open && "hidden")}>
        <FailedEmails
          failures={failures}
          onWrite={(f) => write({ to: f.to_email, subject: f.subject })}
        />
      </div>

      <div className={cn("mb-3 space-y-3 lg:block", open && "hidden")}>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <SearchBox value={search} onChange={onSearch} placeholder="Search all emails" />
          </div>
          <button type="button" onClick={() => write()} className={cn(BTN_PRIMARY, "min-h-[44px]")}>
            <PenLine size={15} aria-hidden="true" />
            <span>
              {isBlank(mail) ? "New" : "Draft"}
              <span className="sr-only sm:not-sr-only"> email</span>
            </span>
          </button>
        </div>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <FilterTabs
              label="Choose emails"
              value={tab}
              onChange={(key) => {
                setOpen((o) => (o?.kind === "new" ? o : null));
                go({ box: key as Box });
              }}
              tabs={[
                { key: "inbox", label: "Inbox" },
                { key: "customers", label: "Customers" },
                { key: "unread", label: "Unread", count: unread },
                { key: "replies", label: "Replies" },
                { key: "sent", label: "Sent" },
                ...(mailbox.sorted ? [{ key: "automatic", label: "Automatic" }] : []),
              ]}
            />
          </div>
          <button
            type="button"
            onClick={() => checkMail(false)}
            disabled={checking}
            aria-label={checking ? "Checking for new emails" : "Check for new emails"}
            title="Check for new emails"
            className={cn(BTN, "flex-shrink-0")}
          >
            <RefreshCw
              size={15}
              aria-hidden="true"
              className={checking ? "animate-spin" : undefined}
            />
            <span aria-hidden="true" className="hidden md:inline">
              {checking ? "Checking" : "Check mail"}
            </span>
          </button>
        </div>
        {box === "unread" && unread > 0 && (
          <button type="button" onClick={markAllRead} className={BTN}>
            Mark all {unread} as read
          </button>
        )}
      </div>

      {mailbox.error && (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          Could not load the emails: {mailbox.error}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] lg:flex lg:min-h-0 lg:flex-1">
        {/* List */}
        <section
          aria-label="Emails"
          aria-busy={loading}
          className={cn(
            "transition-opacity lg:flex lg:w-[340px] lg:flex-shrink-0 lg:flex-col lg:border-r lg:border-[var(--border)] xl:w-[400px]",
            open && "hidden",
            loading && "opacity-60"
          )}
        >
          <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            {rows === 0 && !mailbox.error && (
              <div className="p-3">
                <EmptyNote
                  title={mailbox.q ? "No emails found" : EMPTY[box][0]}
                  body={mailbox.q ? "Try a shorter search or another tab." : EMPTY[box][1]}
                />
              </div>
            )}
            <ul className="divide-y divide-[var(--border)]">
              {box === "sent"
                ? sent.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => openSent(m)}
                        className={rowClass(open?.kind === "sent" && open.item.id === m.id)}
                      >
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0 truncate text-sm font-semibold text-[var(--txt)]">
                            {m.to_email}
                          </span>
                          <When iso={m.at} />
                        </span>
                        <span className="mt-0.5 block truncate text-[13px] text-[var(--txt2)]">
                          {m.subject || "(no subject)"}
                        </span>
                        {(m.automatic || m.delivery === "bounced") && (
                          <span className="mt-1.5 flex gap-1.5">
                            {m.automatic && <Tag>Automatic</Tag>}
                            {m.delivery === "bounced" && <DeliveryTag mail={m} />}
                          </span>
                        )}
                      </button>
                    </li>
                  ))
                : conversations.map((c) => {
                    const isNew = isUnread(c);
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => setOpen({ kind: "thread", item: c })}
                          className={rowClass(thread?.id === c.id)}
                        >
                          <span className="flex items-center gap-2">
                            <span
                              className={cn(
                                "min-w-0 truncate text-sm text-[var(--txt)]",
                                isNew ? "font-bold" : "font-medium"
                              )}
                            >
                              {isNew && (
                                <>
                                  <span
                                    aria-hidden="true"
                                    className="mr-2 inline-block h-2 w-2 rounded-full bg-[#2563EB] align-middle"
                                  />
                                  <span className="sr-only">Unread. </span>
                                </>
                              )}
                              {c.name}
                              {c.count > 1 && (
                                <span className="num ml-1.5 font-normal text-[var(--txt2)]">
                                  {c.count}
                                </span>
                              )}
                            </span>
                            {c.clientId && <Tag tone="blue">Customer</Tag>}
                            {isAllowedSender(c.email) && <Tag>Our notice</Tag>}
                            {replies[c.id]?.text.trim() && <Tag tone="amber">Draft</Tag>}
                            <span className="ml-auto flex-shrink-0">
                              <When iso={c.lastAt} />
                            </span>
                          </span>
                          <span
                            className={cn(
                              "mt-0.5 block truncate text-[13.5px] text-[var(--txt)]",
                              isNew && "font-semibold"
                            )}
                          >
                            {c.subject}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[var(--txt2)]">
                            {c.messages.some(
                              (m) => parseAttachments(m.attachments_meta ?? undefined).length > 0
                            ) && (
                              <Paperclip
                                size={13}
                                aria-label="Has files"
                                className="flex-shrink-0"
                              />
                            )}
                            <span className="min-w-0 truncate">
                              {c.answered && "You: "}
                              {c.preview}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
            </ul>
          </div>
          {pages > 1 && (
            <nav
              aria-label="Pages"
              className="flex flex-shrink-0 items-center justify-between gap-2 border-t border-[var(--border)] px-3 py-2.5"
            >
              <button
                type="button"
                disabled={mailbox.page <= 1 || loading}
                onClick={() => go({ page: mailbox.page - 1 })}
                className={BTN}
              >
                Newer
              </button>
              <span className="num text-[13px] text-[var(--txt2)]">
                Page {mailbox.page} of {pages}
              </span>
              <button
                type="button"
                disabled={mailbox.page >= pages || loading}
                onClick={() => go({ page: mailbox.page + 1 })}
                className={BTN}
              >
                Older
              </button>
            </nav>
          )}
        </section>

        {/* Reading and writing */}
        <section
          aria-label={open?.kind === "new" ? "New email" : "Open email"}
          className={cn("min-w-0 flex-1 flex-col lg:flex", open ? "flex" : "hidden")}
        >
          {!open && (
            <p className="m-auto px-6 text-sm text-[var(--txt2)]">Choose an email to read it.</p>
          )}
          {open?.kind === "new" && (
            <Compose
              mail={mail}
              onChange={setMail}
              onBack={() => setOpen(null)}
              onDiscard={discard}
              onSent={() => {
                setMail(blankEmail());
                setOpen(null);
                startTx(() => router.refresh());
              }}
            />
          )}
          {open?.kind === "sent" && (
            <SentView
              key={open.item.id}
              mail={open.item}
              body={bodies[open.item.id]}
              onBack={() => setOpen(null)}
              onWrite={() => write({ to: open.item.to_email })}
            />
          )}
          {thread && (
            <ConversationView
              key={thread.id}
              thread={thread}
              bodies={bodies}
              draft={replies[thread.id] ?? noDraft}
              onDraft={(change) => {
                const id = thread.id;
                setReplies((r) => ({ ...r, [id]: change(r[id] ?? noDraft) }));
              }}
              onBack={() => setOpen(null)}
              onUnread={() => {
                void markRead(thread.id, false);
                setOpen(null);
              }}
              onSent={(message, body) => {
                asked.current.add(message.id);
                setBodies((b) => ({ ...b, [message.id]: { body } }));
                setReplies(({ [thread.id]: _sent, ...rest }) => rest);
                setOpen({
                  kind: "thread",
                  item: { ...thread, messages: [...thread.messages, message], answered: true },
                });
                startTx(() => router.refresh());
              }}
            />
          )}
        </section>
      </div>
    </div>
  );
}
