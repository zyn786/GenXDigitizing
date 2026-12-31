import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.fn();
const inserted: { table: string; row: any }[] = [];
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      insert: async (row: any) => {
        inserted.push({ table, row });
        return { error: null };
      },
    }),
  }),
}));

import {
  emailLeadMessage,
  emailFilesReady,
  emailOrderCancelled,
  emailRequestReceived,
  emailRevisionRequested,
} from "./index";
import { htmlToText, money } from "./layout";
import { sendEmail, worthRetrying } from "./send";

const last = () => send.mock.calls.at(-1)![0];
const mail = { to: "a@example.com", subject: "Hi", html: "<p>Body</p>" };

beforeEach(() => {
  send.mockReset().mockResolvedValue({ data: { id: "r1" }, error: null });
  inserted.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("sendEmail", () => {
  it("records what was sent", async () => {
    expect(await sendEmail(mail)).toEqual({ success: true, id: "r1" });
    expect(inserted).toMatchObject([{ table: "sent_emails", row: { to_email: "a@example.com" } }]);
  });

  it("retries a busy service with the same key, so it cannot send twice", async () => {
    vi.useFakeTimers();
    send.mockResolvedValueOnce({ data: null, error: { statusCode: 429, message: "slow down" } });
    const done = sendEmail(mail);
    await vi.runAllTimersAsync();
    expect((await done).success).toBe(true);
    vi.useRealTimers();
    const keys = send.mock.calls.map((c) => c[1].idempotencyKey);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it("does not retry a refused email, and records the failure", async () => {
    send.mockResolvedValue({ data: null, error: { statusCode: 422, message: "bad address" } });
    expect((await sendEmail(mail)).success).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
    expect(inserted.map((i) => i.table)).toEqual(["email_failures"]);
  });

  it("retries when the service gives no status", () => {
    expect(worthRetrying(new Error("timeout"))).toBe(true);
    expect(worthRetrying({ statusCode: 500 })).toBe(true);
    expect(worthRetrying({ statusCode: 401 })).toBe(false);
  });
});

describe("what customers type", () => {
  const evil = '<a href="https://bad.example">Click</a>';

  it("cannot put links or markup in an email", async () => {
    await emailRequestReceived({
      to: "a@example.com",
      name: evil,
      subject: evil,
      reference: "GX-ABC123",
    });
    expect(last().html).not.toContain('href="https://bad.example"');
    await emailRevisionRequested({
      to: "a@example.com",
      clientName: evil,
      orderNumber: "OD-1",
      revisionNotes: `${evil}\nsecond line`,
    });
    expect(last().html).not.toContain('href="https://bad.example"');
    expect(last().html).toContain("<br/>second line");
  });
});

describe("emailFilesReady", () => {
  const order = {
    to: "a@example.com",
    clientName: "Terry Hill",
    orderNumber: "OD-1",
    designName: "Left chest",
    pdf: Buffer.from("x"),
  };
  const invoice = { id: "i1", number: "INV-1", amount: 22.5, currency: "USD", paid: false };

  it("asks for payment with the invoice while money is owed", async () => {
    await emailFilesReady({ ...order, invoice });
    expect(last().html).toContain("Pay $22.50");
    expect(last().html).not.toContain("Download your files");
    expect(last().attachments[0].filename).toBe("invoice-INV-1.pdf");
    expect(last().bcc).toBeUndefined();
  });

  it("gives the download and the receipt once it is paid", async () => {
    await emailFilesReady({ ...order, invoice: { ...invoice, paid: true, payment: "Wise TX9" } });
    expect(last().subject).toContain("receipt");
    expect(last().html).toContain("Download your files");
    expect(last().html).toContain("Wise TX9");
    expect(last().attachments[0].filename).toBe("receipt-INV-1.pdf");
    expect(last().bcc).toContain("trustpilot");
  });

  it("mentions no money when the order was free", async () => {
    await emailFilesReady({ ...order, pdf: undefined, invoice: null });
    expect(last().html).toContain("Download your files");
    expect(last().html).not.toMatch(/Invoice|Receipt|\$/);
  });

  it("does not invite a second review for a revision", async () => {
    await emailFilesReady({ ...order, revised: true, invoice: { ...invoice, paid: true } });
    expect(last().bcc).toBeUndefined();
  });
});

describe("emailOrderCancelled", () => {
  it("only says there is nothing to pay when nothing was paid", async () => {
    const m = { to: "a@example.com", clientName: "Terry", orderNumber: "OD-1" };
    await emailOrderCancelled(m);
    expect(last().html).toContain("nothing to pay");
    await emailOrderCancelled({ ...m, paid: 7 });
    expect(last().html).toContain("$7.00");
    expect(last().html).not.toContain("nothing to pay");
  });
});

describe("emailLeadMessage", () => {
  it("does not greet twice", async () => {
    await emailLeadMessage({
      to: "a@example.com",
      name: "Dana",
      subject: "S",
      message: "Hi Dana,\nOk",
    });
    expect(last().html.match(/Hi Dana/g)).toHaveLength(1);
    await emailLeadMessage({
      to: "a@example.com",
      name: "Dana",
      subject: "S",
      message: "Your price",
    });
    expect(last().html).toContain("Hi Dana,");
  });
});

describe("text", () => {
  it("keeps links and line breaks in the plain copy", () => {
    expect(htmlToText('<p>One</p><p><a href="https://x.co/a?b=1&amp;c=2">Pay</a></p>')).toBe(
      "One\n\nPay (https://x.co/a?b=1&c=2)"
    );
  });
  it("shows cents", () => {
    expect(money(22.5)).toBe("$22.50");
  });
});
