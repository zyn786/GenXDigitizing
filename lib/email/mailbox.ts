import { bareAddress, isAllowedSender, DEFAULT_REPLY_TO } from "@/lib/email/address";
import { isMissingColumn } from "@/lib/db-errors";
import { looksLikeHtml, stripTags } from "@/lib/email-text";

/**
 * Reads for the admin Email page. Uses the service-role client, because
 * `email_thread_summary` is closed to signed-in users, so callers must have
 * checked that the user is an admin.
 */

export const BOXES = ["inbox", "customers", "unread", "replies", "automatic", "sent"] as const;
export type Box = (typeof BOXES)[number];

const PAGE_SIZE = 30;
const EXCERPT = 200;
/** Thread ids travel in the request address, so a search returns only the newest. */
const MAX_SEARCH_THREADS = 60;

// Without body_html: it is most of the size of an email, and the list shows one
// line of text. It is read only for an email that has no text version.
const IN_COLUMNS =
  "id, from_email, to_email, cc_emails, subject, body_text, received_at, attachments_meta, is_read, sender_name, message_id, resend_id, thread_id, references";
const OUT_COLUMNS =
  "id, to_email, from_email, subject, body, sent_at, sent_by, resend_id, attachments_meta, message_id, thread_id, references";

export interface MailMessage {
  id: string;
  direction: "in" | "out";
  at: string;
  from_email: string;
  to_email: string;
  cc_emails?: string | null;
  sender_name?: string | null;
  subject: string;
  /** Start of the message. The full body is fetched when it is opened. */
  excerpt: string;
  attachments_meta?: string | null;
  resend_id?: string | null;
  message_id?: string | null;
  references?: string | null;
}

export interface Conversation {
  id: string;
  name: string;
  email: string;
  subject: string;
  preview: string;
  /** The newest message is ours, so nobody is waiting for us. */
  answered: boolean;
  lastAt: string;
  count: number;
  unread: number;
  /** Our address that a reply goes out from. */
  replyFrom: string;
  clientId: string | null;
  messages: MailMessage[];
}

export interface SentMail extends MailMessage {
  /** Sent by the website and not written by a person. */
  automatic: boolean;
  delivery: "delivered" | "bounced" | null;
}

export interface Mailbox {
  box: Box;
  q: string;
  page: number;
  pageSize: number;
  total: number;
  /** Unread conversations, without the automatic ones. */
  unread: number;
  /** The database can tell automatic emails apart (migration 073). */
  sorted: boolean;
  conversations: Conversation[];
  sent: SentMail[];
  error: string | null;
}

type Row = Record<string, any>;

/** Search text that is safe inside a quoted PostgREST filter. */
export function cleanSearch(q: string | undefined): string {
  return String(q ?? "")
    .replace(/["\\%*]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

const matching = (columns: string[], q: string) =>
  columns.map((c) => `${c}.ilike."%${q}%"`).join(",");

/** One line for the list: what this email says, without links and older emails. */
export function excerpt(text: string | null | undefined): string {
  const line = String(text ?? "")
    .replace(/<(https?:|mailto:)[^>]*>|\[cid:[^\]]*\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  // "On Thu, Dec 31, 2026 ... wrote:" and forwarded headers start the older email.
  const older = line.search(
    /On (Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*, [A-Z][a-z]{2,8} \d{1,2}, \d{4}|-{5,} ?(Forwarded|Original) message|From: .{1,120}\[mailto:/i
  );
  return (older > 0 ? line.slice(0, older) : line).trim().slice(0, EXCERPT);
}

function inbound({ body_html, body_text, received_at, ...m }: Row): MailMessage {
  return {
    ...m,
    direction: "in",
    at: received_at,
    excerpt: excerpt(body_text?.trim() || stripTags(body_html)),
  } as MailMessage;
}

function outbound({ body, sent_at, sent_by: _by, ...m }: Row): MailMessage {
  return {
    ...m,
    direction: "out",
    at: sent_at,
    excerpt: excerpt(looksLikeHtml(body) ? stripTags(body) : body),
  } as MailMessage;
}

/** Reply from the address the customer wrote to, if it is one that people read. */
export function replyAddress(messages: MailMessage[]): string {
  const received = messages
    .filter((m) => m.direction === "in")
    .flatMap((m) => String(m.to_email ?? "").split(","))
    .map(bareAddress);
  return received.find((a) => isAllowedSender(a) && !/^no-?reply@/.test(a)) ?? DEFAULT_REPLY_TO;
}

export function buildConversations(
  threads: Row[],
  messages: MailMessage[],
  clientIds: Record<string, string> = {}
): Conversation[] {
  const byThread = new Map<string, MailMessage[]>();
  for (const m of [...messages].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
    const id = (m as Row).thread_id;
    byThread.set(id, [...(byThread.get(id) ?? []), m]);
  }
  return threads.flatMap((t) => {
    const list = byThread.get(t.thread_id) ?? [];
    const last = list[list.length - 1];
    if (!last) return [];
    const first = list.find((m) => m.direction === "in");
    const email = bareAddress(first ? first.from_email : last.to_email);
    return [
      {
        id: t.thread_id,
        name: first?.sender_name || email,
        email,
        subject: (first ?? last).subject || "(no subject)",
        preview: last.excerpt,
        answered: last.direction === "out",
        lastAt: t.last_at,
        count: list.length,
        unread: Number(t.unread_count) || 0,
        replyFrom: replyAddress(list),
        clientId: clientIds[email] ?? null,
        messages: list,
      },
    ];
  });
}

export async function loadMailbox(
  db: any,
  opts: { box: Box; q?: string; page?: number }
): Promise<Mailbox> {
  const [box, unread] = await Promise.all([loadBox(db, opts), countUnread(db)]);
  return { ...box, ...unread };
}

async function countUnread(db: any): Promise<Pick<Mailbox, "unread" | "sorted">> {
  // Not a head request: those return no error text, and a missing column has
  // to be told apart from other errors.
  const count = () =>
    db
      .from("email_thread_summary")
      .select("thread_id", { count: "exact" })
      .gt("unread_count", 0)
      .limit(1);
  const people = await count().eq("is_automatic", false);
  if (!isMissingColumn(people.error)) return { unread: people.count ?? 0, sorted: true };
  return { unread: (await count()).count ?? 0, sorted: false };
}

async function loadBox(db: any, opts: { box: Box; q?: string; page?: number }): Promise<Mailbox> {
  const q = cleanSearch(opts.q);
  const page = Math.max(1, opts.page || 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  const result: Mailbox = {
    box: opts.box,
    q,
    page,
    pageSize: PAGE_SIZE,
    total: 0,
    unread: 0,
    sorted: false,
    conversations: [],
    sent: [],
    error: null,
  };
  const fail = (error: { message: string }) => {
    console.error("[mailbox]", error.message);
    return { ...result, error: error.message };
  };

  if (opts.box === "sent") {
    let query = db.from("sent_emails").select(OUT_COLUMNS, { count: "exact" });
    if (q) query = query.or(matching(["to_email", "subject", "body"], q));
    const { data, count, error } = await query
      .order("sent_at", { ascending: false })
      .range(from, to);
    if (error) return fail(error);

    const rows: Row[] = data ?? [];
    const ids = rows.map((r) => r.resend_id).filter(Boolean);
    const events = ids.length
      ? await db
          .from("email_events")
          .select("email_id, event_type")
          .in("email_id", ids)
          .in("event_type", ["email.delivered", "email.bounced"])
      : { data: [] };
    const state: Record<string, SentMail["delivery"]> = {};
    for (const e of events.data ?? []) {
      if (e.event_type === "email.bounced") state[e.email_id] = "bounced";
      else state[e.email_id] ??= "delivered";
    }
    result.total = count ?? 0;
    result.sent = rows.map((r) => ({
      ...outbound(r),
      automatic: !r.sent_by,
      delivery: state[r.resend_id] ?? null,
    }));
    return result;
  }

  let found: string[] | null = null;
  if (opts.box === "customers") {
    const { data: customers, error: noCustomers } = await db
      .from("clients")
      .select("users!inner(email)")
      .limit(500);
    if (noCustomers) return fail(noCustomers);
    const emails = [
      ...new Set<string>(
        customers.map((c: Row) => cleanSearch(bareAddress(c.users?.email))).filter(Boolean)
      ),
    ];
    // In groups, because every address travels in the request.
    const groups = Array.from({ length: Math.ceil(emails.length / 50) }, (_, i) =>
      emails.slice(i * 50, i * 50 + 50)
    );
    const mail = await Promise.all(
      groups.map((group) =>
        db
          .from("received_emails")
          .select("thread_id, received_at")
          .not("thread_id", "is", null)
          .or(group.map((e) => `from_email.ilike."%${e}%"`).join(","))
          .order("received_at", { ascending: false })
          .limit(500)
      )
    );
    const failed = mail.find((m) => m.error);
    if (failed) return fail(failed.error);
    const newest = mail
      .flatMap((m) => m.data as Row[])
      .sort((a, b) => Date.parse(b.received_at) - Date.parse(a.received_at));
    found = [...new Set(newest.map((r) => r.thread_id as string))].slice(0, MAX_SEARCH_THREADS);
    if (found.length === 0) return result;
  }
  if (q) {
    const [received, sent] = await Promise.all([
      db
        .from("received_emails")
        .select("thread_id")
        .not("thread_id", "is", null)
        .or(matching(["from_email", "sender_name", "to_email", "subject", "body_text"], q))
        .order("received_at", { ascending: false })
        .limit(200),
      db
        .from("sent_emails")
        .select("thread_id")
        .not("thread_id", "is", null)
        .or(matching(["to_email", "subject", "body"], q))
        .order("sent_at", { ascending: false })
        .limit(200),
    ]);
    const error = received.error ?? sent.error;
    if (error) return fail(error);
    const matches = [
      ...new Set<string>([...received.data, ...sent.data].map((r: Row) => r.thread_id)),
    ];
    const customers = found;
    found = (customers ? matches.filter((id) => customers.includes(id)) : matches).slice(
      0,
      MAX_SEARCH_THREADS
    );
    if (found.length === 0) return result;
  }

  const threadQuery = (flags: boolean, sorted: boolean) => {
    let query = db
      .from("email_thread_summary")
      .select("thread_id, last_at, unread_count", { count: "exact" });
    if (flags) query = query.eq("has_inbound", true);
    if (opts.box === "automatic") query = query.eq("is_automatic", true);
    // A search in Inbox looks through all mail, so nothing seems lost.
    else if (sorted && !(q && opts.box === "inbox")) query = query.eq("is_automatic", false);
    if (opts.box === "unread") query = query.gt("unread_count", 0);
    if (opts.box === "replies") query = query.eq("has_outbound", true);
    if (found) query = query.in("thread_id", found);
    return query.order("last_at", { ascending: false }).range(from, to);
  };
  let threads = await threadQuery(true, true);
  // is_automatic arrives with migration 073, has_inbound and has_outbound with 039.
  if (isMissingColumn(threads.error) && opts.box !== "automatic") {
    threads = await threadQuery(true, false);
    if (isMissingColumn(threads.error) && opts.box !== "replies")
      threads = await threadQuery(false, false);
  }
  if (threads.error) return fail(threads.error);
  result.total = threads.count ?? 0;

  const ids = (threads.data ?? []).map((t: Row) => t.thread_id);
  if (ids.length === 0) return result;
  const [received, sent] = await Promise.all([
    db.from("received_emails").select(IN_COLUMNS).in("thread_id", ids),
    db.from("sent_emails").select(OUT_COLUMNS).in("thread_id", ids),
  ]);
  const error = received.error ?? sent.error;
  if (error) return fail(error);

  const senders = [...new Set(received.data.map((m: Row) => bareAddress(m.from_email)))];
  const noText = received.data.filter((m: Row) => !m.body_text?.trim()).map((m: Row) => m.id);
  const [{ data: clients }, { data: htmlOnly }] = await Promise.all([
    db.from("clients").select("id, users!inner(email)").in("users.email", senders),
    noText.length
      ? db.from("received_emails").select("id, body_html").in("id", noText)
      : { data: [] },
  ]);
  const clientIds: Record<string, string> = {};
  for (const c of clients ?? []) clientIds[bareAddress(c.users?.email)] = c.id;
  const html: Record<string, string> = {};
  for (const m of htmlOnly ?? []) html[m.id] = m.body_html;

  const messages = [
    ...received.data.map((m: Row) => inbound({ ...m, body_html: html[m.id] })),
    ...sent.data.map(outbound),
  ];

  result.conversations = buildConversations(threads.data, messages, clientIds);
  return result;
}
