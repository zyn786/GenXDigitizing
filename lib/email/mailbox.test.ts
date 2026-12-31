import { describe, expect, it, vi } from "vitest";
import { buildConversations, cleanSearch, excerpt, loadMailbox, replyAddress } from "./mailbox";
import { splitQuoted } from "@/lib/email-text";

const msg = (over: Record<string, unknown> = {}) =>
  ({
    id: "m1",
    thread_id: "t1",
    direction: "in",
    at: "2026-12-30T10:00:00Z",
    from_email: "Dana <dana@shop.com>",
    sender_name: "Dana",
    to_email: "orders@genxdigitizing.com",
    subject: "Cap logo",
    excerpt: "Hello",
    ...over,
  }) as any;

/** A database that answers each table with fixed rows and records the filters. */
function fakeDb(tables: Record<string, any[]>) {
  const calls: [string, string, ...unknown[]][] = [];
  const db = {
    from(table: string) {
      const rows = tables[table] ?? [];
      const b: any = {
        then: (ok: any, bad: any) =>
          Promise.resolve({ data: rows, count: rows.length, error: null }).then(ok, bad),
      };
      for (const m of ["select", "eq", "gt", "in", "or", "not", "order", "range", "limit"]) {
        b[m] = (...args: unknown[]) => (calls.push([table, m, ...args]), b);
      }
      return b;
    },
  };
  return { db, calls };
}

describe("cleanSearch", () => {
  it("removes what could change the filter", () => {
    expect(cleanSearch('  a"b%*\\ c,(d) ')).toBe("a b c,(d)");
    expect(cleanSearch(undefined)).toBe("");
  });
});

describe("excerpt", () => {
  it("shows what this email says, not its links or the one before", () => {
    expect(excerpt("Shall we start?On Thu, Dec 31, 2026, 8:41 PM GenX wrote:\n> Hi")).toBe(
      "Shall we start?"
    );
    expect(excerpt("Hi <https://track.example/abc?x=1>\n there [cid:image001.jpg@01]")).toBe(
      "Hi there"
    );
    expect(excerpt("Following up. From: Angie [mailto:a@b.com] Sent: Monday")).toBe(
      "Following up."
    );
  });
  it("keeps an ordinary sentence whole", () => {
    expect(excerpt("On Monday we need 3 < 4 caps")).toBe("On Monday we need 3 < 4 caps");
    expect(excerpt("On Thu, Dec 31, 2026 Ann wrote: hi")).toContain("Ann wrote");
  });
});

describe("replyAddress", () => {
  it("answers from the address the customer wrote to", () => {
    expect(replyAddress([msg()])).toBe("orders@genxdigitizing.com");
  });
  it("uses support when that address is not ours or is not read", () => {
    expect(replyAddress([msg({ to_email: "someone@else.com" })])).toBe(
      "support@genxdigitizing.com"
    );
    expect(replyAddress([msg({ to_email: "noreply@genxdigitizing.com" })])).toBe(
      "support@genxdigitizing.com"
    );
  });
});

describe("buildConversations", () => {
  const threads = [{ thread_id: "t1", last_at: "2026-12-30T11:00:00Z", unread_count: "2" }];

  it("puts messages in order and names the customer", () => {
    const ours = msg({
      id: "m2",
      direction: "out",
      at: "2026-12-30T11:00:00Z",
      from_email: "support@genxdigitizing.com",
      to_email: "dana@shop.com",
      excerpt: "Hi Dana",
    });
    const [c] = buildConversations(threads, [ours, msg()], { "dana@shop.com": "c1" });
    expect(c.messages.map((m) => m.id)).toEqual(["m1", "m2"]);
    expect(c).toMatchObject({
      name: "Dana",
      email: "dana@shop.com",
      preview: "Hi Dana",
      answered: true,
      unread: 2,
      clientId: "c1",
    });
  });
  it("leaves out a conversation with no messages", () => {
    expect(buildConversations(threads, [])).toEqual([]);
  });
});

describe("loadMailbox", () => {
  it("marks automatic and bounced emails in Sent", async () => {
    const { db } = fakeDb({
      sent_emails: [
        { id: "a", resend_id: "r1", sent_by: null, body: "<p>Hi</p>", sent_at: "x" },
        { id: "b", resend_id: "r2", sent_by: "u1", body: "Hi", sent_at: "x" },
      ],
      email_events: [
        { email_id: "r1", event_type: "email.bounced" },
        { email_id: "r1", event_type: "email.delivered" },
      ],
    });
    const { sent } = await loadMailbox(db, { box: "sent" });
    expect(sent[0]).toMatchObject({ automatic: true, delivery: "bounced", excerpt: "Hi" });
    expect(sent[1]).toMatchObject({ automatic: false, delivery: null });
    expect(sent[0]).not.toHaveProperty("body");
  });

  it("lists only conversations with customers in Customers", async () => {
    const { db, calls } = fakeDb({
      clients: [{ users: { email: "Dana@shop.com" } }],
      received_emails: [{ thread_id: "t1", received_at: "2026-12-30T10:00:00Z" }],
    });
    await loadMailbox(db, { box: "customers" });
    expect(calls).toContainEqual(["received_emails", "or", 'from_email.ilike."%dana@shop.com%"']);
    expect(calls).toContainEqual(["email_thread_summary", "in", "thread_id", ["t1"]]);
  });

  it("does not list everyone's mail when there are no customers", async () => {
    const { db } = fakeDb({ email_thread_summary: [{ thread_id: "t1" }] });
    expect((await loadMailbox(db, { box: "customers" })).conversations).toEqual([]);
  });

  it("searches all mail and stops when nothing matches", async () => {
    const { db, calls } = fakeDb({});
    const box = await loadMailbox(db, { box: "inbox", q: "cap" });
    expect(box.conversations).toEqual([]);
    expect(calls).toContainEqual([
      "sent_emails",
      "or",
      'to_email.ilike."%cap%",subject.ilike."%cap%",body.ilike."%cap%"',
    ]);
  });

  const automaticFilters = (calls: any[]) =>
    calls.filter((c) => c[1] === "eq" && c[2] === "is_automatic").map((c) => c[3]);

  it("keeps automatic emails out of Inbox and lists them in their own tab", async () => {
    const inbox = fakeDb({});
    expect((await loadMailbox(inbox.db, { box: "inbox" })).sorted).toBe(true);
    expect(automaticFilters(inbox.calls)).toEqual([false, false]); // the list and the count
    const own = fakeDb({});
    await loadMailbox(own.db, { box: "automatic" });
    expect(automaticFilters(own.calls).sort()).toEqual([false, true]);
  });

  it("searches automatic emails from Inbox too", async () => {
    const { db, calls } = fakeDb({ received_emails: [{ thread_id: "t1" }] });
    await loadMailbox(db, { box: "inbox", q: "etsy" });
    expect(automaticFilters(calls)).toEqual([false]); // only the count
  });

  it("still works before migration 073", async () => {
    const { db } = fakeDb({ email_thread_summary: [{ thread_id: "t1", unread_count: 1 }] });
    const old = {
      from: (t: string) => {
        const b: any = db.from(t);
        const eq = b.eq;
        b.eq = (column: string, value: unknown) => {
          if (column === "is_automatic")
            b.then = (ok: any) =>
              Promise.resolve({
                data: null,
                error: { message: "column email_thread_summary.is_automatic does not exist" },
              }).then(ok);
          return eq(column, value);
        };
        return b;
      },
    };
    const box = await loadMailbox(old, { box: "inbox" });
    expect(box).toMatchObject({ error: null, total: 1, unread: 1, sorted: false });
  });

  it("reads the HTML only of emails that have no text", async () => {
    const row = { thread_id: "t1", from_email: "dana@shop.com", received_at: "2026-12-30" };
    const { db, calls } = fakeDb({
      email_thread_summary: [{ thread_id: "t1", last_at: "2026-12-30", unread_count: 0 }],
      received_emails: [
        { ...row, id: "a", body_text: "Plain", body_html: "<p>Not read</p>" },
        { ...row, id: "b", body_text: " ", body_html: "<p>From HTML</p>" },
      ],
    });
    const { conversations } = await loadMailbox(db, { box: "inbox" });
    expect(conversations[0].messages.map((m) => m.excerpt)).toEqual(["Plain", "From HTML"]);
    const selects = calls.filter((c) => c[0] === "received_emails" && c[1] === "select");
    expect(selects[0][2]).not.toContain("body_html");
    expect(calls).toContainEqual(["received_emails", "in", "id", ["b"]]);
  });

  it("reports a failed read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { db } = fakeDb({});
    const broken = {
      from: (t: string) => {
        const b: any = db.from(t);
        b.then = (ok: any) => Promise.resolve({ data: null, error: { message: "down" } }).then(ok);
        return b;
      },
    };
    expect((await loadMailbox(broken, { box: "inbox" })).error).toBe("down");
  });
});

describe("splitQuoted", () => {
  it("separates the answer from the older messages", () => {
    const { text, quoted } = splitQuoted(
      "Yes please\n\nOn Mon, Dec 28 Support wrote:\n> Shall we?"
    );
    expect(text).toBe("Yes please");
    expect(quoted).toContain("Shall we?");
  });
  it("keeps a message that only starts with On", () => {
    expect(splitQuoted("On Monday we need it").quoted).toBe("");
  });
});
