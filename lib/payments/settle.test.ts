import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, any>;
const tables: Record<string, Row[]> = {};
/** In-memory stand-in that really applies filters, so conditional updates behave. */
const db = {
  from(table: string) {
    const f: ((r: Row) => boolean)[] = [];
    let patch: Row | null = null;
    const run = () => {
      const hit = (tables[table] ?? []).filter((r) => f.every((t) => t(r)));
      const out = hit.map((r) => ({ ...r }));
      if (patch) hit.forEach((r) => Object.assign(r, patch));
      return out;
    };
    const b: any = {
      select: () => b,
      update: (p: Row) => ((patch = p), b),
      eq: (k: string, v: any) => (f.push((r) => r[k] === v), b),
      neq: (k: string, v: any) => (f.push((r) => r[k] !== v), b),
      in: (k: string, v: any[]) => (f.push((r) => v.includes(r[k])), b),
      gt: (k: string, v: any) => (f.push((r) => r[k] > v), b),
      lte: (k: string, v: any) => (f.push((r) => r[k] <= v), b),
      ilike: (k: string, v: string) => (
        f.push((r) => (r[k] ?? "").toLowerCase().startsWith(v.replace("%", "").toLowerCase())),
        b
      ),
      order: () => b,
      limit: () => b,
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (ok: any, no: any) => Promise.resolve({ data: run(), error: null }).then(ok, no),
    };
    return b;
  },
};

const email = vi.fn(async (_: any) => ({ success: true }));
const owner = vi.fn(async (_: any) => ({ sent: 1, failed: 0 }));
const paypal = { getPayPalOrder: vi.fn(), capturePayPalOrder: vi.fn() };
vi.mock("@/lib/email", () => ({ emailPaymentConfirmed: (p: any) => email(p) }));
const filesReady = vi.fn(async (..._: any[]) => ({ success: true }));
vi.mock("@/lib/email/files-ready", () => ({ sendFilesReady: (...a: any[]) => filesReady(...a) }));
vi.mock("@/lib/notify-helpers", () => ({
  notifyUser: vi.fn(async () => {}),
  notifyRole: vi.fn(async () => {}),
}));
vi.mock("@/lib/whatsapp/alerts", () => ({
  alertOwner: (a: any) => owner(a),
  alertCustomer: vi.fn(async () => "sent"),
}));
vi.mock("@/lib/pdf/invoice-data", () => ({
  buildInvoicePdf: vi.fn(async () => ({ buffer: Buffer.from("x") })),
}));
vi.mock("./paypal", () => ({
  getPayPalOrder: (...a: any[]) => paypal.getPayPalOrder(...a),
  capturePayPalOrder: (...a: any[]) => paypal.capturePayPalOrder(...a),
}));
const {
  completePayPalOrder,
  creditsFromNotes,
  planFromNotes,
  planPriceFromNotes,
  settleInvoice,
  settlePayPalCapture,
  refundInvoice,
} = await import("./settle");

const invoice = (over: Row = {}): Row => ({
  id: "i1",
  invoice_number: "INV-1",
  amount: "25.00",
  currency: "USD",
  status: "pending",
  notes: null,
  payoneer_ref: null,
  client_id: "c1",
  order_id: "o1",
  orders: { id: "o1", order_number: "GX-1", status: "delivered" },
  clients: {
    id: "c1",
    ltv: 10,
    credit_balance: 2,
    users: { id: "u1", full_name: "Ayesha", email: "a@b.co" },
  },
  ...over,
});
const capture = (over: Row = {}) => ({
  id: "CAP1",
  status: "COMPLETED",
  invoiceId: "i1",
  amount: "25.00",
  currency: "USD",
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  tables.invoices = [invoice()];
  tables.clients = [{ id: "c1", ltv: 10, credit_balance: 2 }];
  tables.client_subscriptions = [];
});

describe("settleInvoice", () => {
  it("counts a payment once, however many times it arrives", async () => {
    const results = await Promise.all(
      [1, 2, 3].map(() => settleInvoice(db, { invoiceId: "i1", method: "bank", reference: "TX9" }))
    );
    expect(results.sort()).toEqual(["already_paid", "already_paid", "paid"]);
    expect(tables.clients[0].ltv).toBe(35);
    expect(filesReady).toHaveBeenCalledTimes(1);
    expect(tables.invoices[0]).toMatchObject({ status: "paid", payoneer_ref: "bank:TX9" });
  });

  it("refuses a refunded invoice", async () => {
    tables.invoices = [invoice({ status: "refunded" })];
    expect(await settleInvoice(db, { invoiceId: "i1", method: "cash" })).toBe("not_payable");
    expect(email).not.toHaveBeenCalled();
    expect(filesReady).not.toHaveBeenCalled();
  });

  it("adds a credit pack that was paid in full", async () => {
    tables.invoices = [
      invoice({ orders: null, notes: "Extra credits: 5 design credits — $25 one-time" }),
    ];
    await settleInvoice(db, { invoiceId: "i1", method: "paypal", reference: "C" });
    expect(tables.clients[0].credit_balance).toBe(7);
  });

  it("keeps credits the customer spent while the payment was settling", async () => {
    tables.invoices = [
      invoice({ orders: null, notes: "Extra credits: 5 design credits — $25 one-time" }),
    ];
    // The invoice was read with a balance of 2; one credit has been used since.
    tables.clients = [{ id: "c1", ltv: 10, credit_balance: 1 }];
    await settleInvoice(db, { invoiceId: "i1", method: "bank" });
    expect(tables.clients[0].credit_balance).toBe(6);
  });

  it("counts two invoices paid at the same moment", async () => {
    tables.invoices = [invoice(), invoice({ id: "i2", invoice_number: "INV-2" })];
    await Promise.all(
      ["i1", "i2"].map((invoiceId) => settleInvoice(db, { invoiceId, method: "bank" }))
    );
    expect(tables.clients[0].ltv).toBe(60);
  });

  it("warns the owner when a paid pack or plan cannot be granted", async () => {
    for (const notes of [
      "Extra credits: 5 design credits — $1 one-time",
      "Subscription: starter plan (10 designs/mo)",
    ]) {
      owner.mockClear();
      tables.invoices = [invoice({ orders: null, amount: "1.00", notes })];
      expect(await settleInvoice(db, { invoiceId: "i1", method: "bank" })).toBe("paid");
      expect(owner).toHaveBeenCalledWith(expect.objectContaining({ title: "Check invoice INV-1" }));
    }
  });
  it("starts the pending plan, and only that one", async () => {
    tables.invoices = [
      invoice({
        orders: null,
        amount: 59,
        notes: "Subscription: starter plan (10 designs/mo) — $59/month",
      }),
    ];
    tables.client_subscriptions = [
      { id: "s1", client_id: "c1", plan: "starter", status: "pending" },
      { id: "s2", client_id: "c1", plan: "pro", status: "cancelled" },
    ];
    await settleInvoice(db, { invoiceId: "i1", method: "paypal", reference: "C" });
    expect(tables.client_subscriptions.map((s) => s.status)).toEqual(["active", "cancelled"]);
  });

  it("ends the old plan when the new one is paid, and not when it is paid short", async () => {
    for (const [amount, statuses] of [
      [289, ["cancelled", "cancelled", "active", "active"]],
      [10, ["active", "cancellation_requested", "pending", "active"]],
    ] as const) {
      tables.invoices = [
        invoice({
          orders: null,
          amount,
          notes: "Subscription: pro plan (50 designs/mo) — $289/month",
        }),
      ];
      tables.client_subscriptions = [
        { id: "s1", client_id: "c1", plan: "starter", status: "active" },
        { id: "s2", client_id: "c1", plan: "business", status: "cancellation_requested" },
        { id: "s3", client_id: "c1", plan: "pro", status: "pending" },
        { id: "s4", client_id: "c2", plan: "starter", status: "active" },
      ];
      await settleInvoice(db, { invoiceId: "i1", method: "bank" });
      expect(tables.client_subscriptions.map((s) => s.status)).toEqual(statuses);
    }
  });

  it("starts a plan sold at a price the admin set, but not one paid short", async () => {
    for (const [amount, status] of [
      [49, "active"],
      [48, "pending"],
    ]) {
      const notes = "Subscription: starter plan (10 designs/mo) — $49/month\nReported: $1/month";
      tables.invoices = [invoice({ orders: null, amount, notes })];
      tables.client_subscriptions = [
        { id: "s1", client_id: "c1", plan: "starter", status: "pending" },
      ];
      await settleInvoice(db, { invoiceId: "i1", method: "bank" });
      expect(tables.client_subscriptions[0].status).toBe(status);
    }
    expect(planPriceFromNotes("Subscription: starter plan (10 designs/mo)")).toBe(59);
    expect(planPriceFromNotes("Subscription: starter plan\n$1/month")).toBe(59);
  });

  const DAY = 86_400_000;
  const renewalNotes = "Subscription renewal: starter plan (10 designs/mo) — $59/month";
  const running = (over: Row = {}): Row => ({
    id: "s1",
    client_id: "c1",
    plan: "starter",
    status: "active",
    designs_total: 10,
    designs_used: 3,
    designs_rolled_over: 0,
    current_period_end: new Date(Date.now() + 2 * DAY).toISOString(),
    ...over,
  });

  it("adds the next month when a renewal is paid, and loses no days", async () => {
    tables.invoices = [invoice({ orders: null, amount: 59, notes: renewalNotes })];
    tables.client_subscriptions = [running()];
    const end = Date.parse(tables.client_subscriptions[0].current_period_end);
    await settleInvoice(db, { invoiceId: "i1", method: "bank" });
    expect(tables.client_subscriptions[0]).toMatchObject({
      status: "active",
      designs_used: 0,
      designs_rolled_over: 5,
    });
    expect(Date.parse(tables.client_subscriptions[0].current_period_end)).toBe(end + 30 * DAY);
    expect(email).toHaveBeenCalledWith(
      expect.objectContaining({ item: "Starter plan, next month" })
    );
    expect(owner).not.toHaveBeenCalled();
  });

  it("starts a paused plan again from the day it is paid", async () => {
    tables.invoices = [invoice({ orders: null, amount: 59, notes: renewalNotes })];
    const past = new Date(Date.now() - 12 * DAY).toISOString();
    tables.client_subscriptions = [
      running({ status: "paused", designs_used: 10, current_period_end: past }),
    ];
    await settleInvoice(db, { invoiceId: "i1", method: "bank" });
    const [s] = tables.client_subscriptions;
    expect(s).toMatchObject({ status: "active", designs_used: 0, designs_rolled_over: 0 });
    expect(Date.parse(s.current_period_end)).toBeGreaterThan(Date.now() + 29 * DAY);
  });

  it("does not add a month that is paid short or has no plan, and says so", async () => {
    for (const [amount, subs] of [
      [5, [running()]],
      [59, []],
    ] as [number, Row[]][]) {
      owner.mockClear();
      tables.invoices = [invoice({ orders: null, amount, notes: renewalNotes })];
      tables.client_subscriptions = subs;
      expect(await settleInvoice(db, { invoiceId: "i1", method: "bank" })).toBe("paid");
      expect(subs[0]?.designs_used ?? 3).toBe(3);
      expect(owner).toHaveBeenCalledWith(expect.objectContaining({ title: "Check invoice INV-1" }));
    }
  });

  it("drops the unpaid next month of the old plan when a new plan starts", async () => {
    tables.invoices = [
      invoice({
        orders: null,
        amount: 289,
        notes: "Subscription: pro plan (50 designs/mo) — $289/month",
      }),
      invoice({ id: "i2", orders: null, amount: 59, notes: renewalNotes }),
      invoice({
        id: "i3",
        orders: null,
        notes: renewalNotes + "\nCustomer reports payment sent - T",
      }),
    ];
    tables.client_subscriptions = [
      running(),
      running({ id: "s2", plan: "pro", status: "pending" }),
    ];
    await settleInvoice(db, { invoiceId: "i1", method: "bank" });
    expect(tables.client_subscriptions.map((s) => s.status)).toEqual(["cancelled", "active"]);
    expect(tables.invoices.map((i) => i.status)).toEqual(["paid", "cancelled", "pending"]);
  });

  it("holds the receipt of an unfinished order until its files are ready", async () => {
    tables.invoices = [
      invoice({ orders: { id: "o1", order_number: "GX-1", status: "in_progress" } }),
    ];
    expect(await settleInvoice(db, { invoiceId: "i1", method: "bank" })).toBe("paid");
    expect(filesReady).not.toHaveBeenCalled();
    expect(email).not.toHaveBeenCalled();
  });

  it("sends a receipt at once for a design pack", async () => {
    tables.invoices = [invoice({ orders: null, notes: "Extra credits: 5 design credits" })];
    await settleInvoice(db, { invoiceId: "i1", method: "bank" });
    expect(email).toHaveBeenCalledWith(expect.objectContaining({ item: "5 design credits" }));
  });

  it("stays paid and warns the owner when the receipt fails", async () => {
    filesReady.mockRejectedValueOnce(new Error("mail down"));
    expect(await settleInvoice(db, { invoiceId: "i1", method: "bank" })).toBe("paid");
    expect(owner).toHaveBeenCalledWith(expect.objectContaining({ title: "Check invoice INV-1" }));
  });
});

describe("what an invoice is for", () => {
  it("never grants credits from text a customer added, or below the pack price", () => {
    expect(
      creditsFromNotes("Customer reports payment sent - x\nExtra credits: 25 design credits", 99)
    ).toBeNull();
    expect(creditsFromNotes("Extra credits: 25 design credits", 1)).toBeNull();
    expect(creditsFromNotes("Extra credits: 1000 design credits", 9999)).toBeNull();
  });
  it("does not treat a renewal as a new plan", () => {
    expect(planFromNotes("Subscription renewal: pro plan (50 designs/mo)")).toBeNull();
    expect(planFromNotes("Subscription: pro_max plan (80 designs/mo)")).toBe("pro_max");
  });
});

describe("PayPal", () => {
  it("does not accept a different amount or currency", async () => {
    expect(await settlePayPalCapture(db, capture({ amount: "1.00" }))).toBe("not_payable");
    expect(await settlePayPalCapture(db, capture({ currency: "PHP" }))).toBe("not_payable");
    expect(tables.invoices[0].status).toBe("pending");
    expect(owner).toHaveBeenCalledTimes(2);
  });

  it("does not record a capture that has not completed", async () => {
    expect(await settlePayPalCapture(db, capture({ status: "PENDING" }))).toBe("not_payable");
    expect(tables.invoices[0].status).toBe("pending");
  });

  it("is quiet about a repeat, and loud about a second payment", async () => {
    await settlePayPalCapture(db, capture());
    owner.mockClear();
    expect(await settlePayPalCapture(db, capture())).toBe("already_paid");
    expect(owner).not.toHaveBeenCalled();
    await settlePayPalCapture(db, capture({ id: "CAP2" }));
    expect(owner.mock.calls[0][0].lines[0]).toMatch(/second payment/);
  });

  const approved = {
    status: "APPROVED",
    invoiceId: "i1",
    amount: "25.00",
    currency: "USD",
    capture: null,
  };

  it("takes the money and settles", async () => {
    paypal.getPayPalOrder.mockResolvedValue(approved);
    paypal.capturePayPalOrder.mockResolvedValue(capture());
    expect(await completePayPalOrder(db, "ORDER")).toBe("success");
    expect(tables.invoices[0].payoneer_ref).toBe("paypal:CAP1");
  });

  it("never charges for an invoice that is already paid, or an altered amount", async () => {
    paypal.getPayPalOrder.mockResolvedValue(approved);
    tables.invoices = [invoice({ status: "paid" })];
    expect(await completePayPalOrder(db, "ORDER")).toBe("success");
    tables.invoices = [invoice({ amount: "99.00" })];
    expect(await completePayPalOrder(db, "ORDER")).toBe("failed");
    expect(paypal.capturePayPalOrder).not.toHaveBeenCalled();
  });

  it("does not capture an order the customer has not approved", async () => {
    paypal.getPayPalOrder.mockResolvedValue({ ...approved, status: "PAYER_ACTION_REQUIRED" });
    expect(await completePayPalOrder(db, "ORDER")).toBe("failed");
    expect(paypal.capturePayPalOrder).not.toHaveBeenCalled();
  });
});

describe("refundInvoice", () => {
  const pack = (over: Row = {}) =>
    invoice({
      orders: null,
      order_id: null,
      status: "paid",
      payoneer_ref: "paypal:CAP1",
      notes: "Extra credits: 5 design credits",
      created_at: "2026-01-10",
      ...over,
    });
  const plan = (over: Row = {}) =>
    pack({ amount: "59.00", notes: "Subscription: starter plan (10 designs/mo)", ...over });
  const sub = (over: Row = {}): Row => ({
    id: "s1",
    client_id: "c1",
    plan: "starter",
    status: "active",
    created_at: "2026-01-09",
    ...over,
  });

  it("takes the credits and the money back once, however many times it arrives", async () => {
    tables.invoices = [pack()];
    tables.clients = [{ id: "c1", ltv: 60, credit_balance: 12 }];
    const results = await Promise.all([1, 2, 3].map(() => refundInvoice(db, "i1")));
    expect(results.map((r) => r.result).sort()).toEqual([
      "already_refunded",
      "already_refunded",
      "refunded",
    ]);
    expect(tables.clients[0]).toMatchObject({ ltv: 35, credit_balance: 7, tier: "new" });
    expect(tables.invoices[0].status).toBe("refunded");
  });

  it("takes only unused credits, and says how many were used", async () => {
    tables.invoices = [pack()];
    tables.clients = [{ id: "c1", ltv: 25, credit_balance: 2 }];
    const { changes } = await refundInvoice(db, "i1");
    expect(tables.clients[0]).toMatchObject({ ltv: 0, credit_balance: 0 });
    expect(changes).toEqual(["2 of 5 credits taken back.", "3 were already used."]);
  });

  it("leaves the credits alone when nothing shows they were added", async () => {
    tables.invoices = [pack({ payoneer_ref: null })];
    tables.clients = [{ id: "c1", ltv: 35, credit_balance: 2 }];
    const { changes } = await refundInvoice(db, "i1");
    expect(tables.clients[0]).toMatchObject({ ltv: 10, credit_balance: 2 });
    expect(changes.join()).toContain("Check the credits");
  });

  it("ends the plan it paid for, and no other", async () => {
    tables.invoices = [plan()];
    tables.client_subscriptions = [
      sub(),
      sub({ id: "s2", plan: "pro" }),
      sub({ id: "s3", client_id: "c2" }),
      sub({ id: "s4", created_at: "2026-02-01" }),
      sub({ id: "s5", status: "pending" }),
    ];
    await refundInvoice(db, "i1");
    expect(tables.client_subscriptions.map((s) => s.status)).toEqual([
      "cancelled",
      "active",
      "active",
      "active",
      "pending",
    ]);
  });

  it("keeps a plan whose later month is paid, and ends it when that month is refunded", async () => {
    const renewal = "Subscription renewal: starter plan (10 designs/mo)";
    tables.invoices = [plan(), plan({ id: "i2", created_at: "2026-02-10", notes: renewal })];
    tables.client_subscriptions = [sub()];
    await refundInvoice(db, "i1");
    expect(tables.client_subscriptions[0].status).toBe("active");
    await refundInvoice(db, "i2");
    expect(tables.client_subscriptions[0].status).toBe("cancelled");
  });

  it("does not refund an unpaid or missing invoice", async () => {
    tables.invoices = [pack({ status: "pending" })];
    expect((await refundInvoice(db, "i1")).result).toBe("not_refundable");
    expect((await refundInvoice(db, "nope")).result).toBe("not_found");
    expect(tables.clients[0].credit_balance).toBe(2);
  });
});
