import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * A small stand-in for the Supabase query builder: records every update and
 * answers selects from `state`. Only what this route touches is modelled.
 */
type Row = Record<string, any>;
const state: {
  invoices: Row[];
  updates: { table: string; payload: Row; filters: [string, any][] }[];
} = {
  invoices: [],
  updates: [],
};

function fakeDb() {
  return {
    from(table: string) {
      const q = {
        table,
        op: "select",
        payload: null as Row | null,
        filters: [] as [string, any][],
      };
      const answer = (single: boolean) => {
        if (q.op === "update") {
          state.updates.push({ table, payload: q.payload!, filters: q.filters });
          if (table === "invoices" && single) {
            const id = q.filters.find(([k]) => k === "id")?.[1];
            const row = state.invoices.find((r) => r.id === id);
            return { data: row ? { ...row, ...q.payload, orders: null } : null, error: null };
          }
          return { data: null, error: null };
        }
        if (table === "invoices") {
          const orderId = q.filters.find(([k]) => k === "order_id")?.[1];
          const rows = state.invoices.filter((r) => r.order_id === orderId);
          return { data: single ? (rows[0] ?? null) : rows, error: null };
        }
        if (table === "clients") return { data: { ltv: 0, user_id: "u1" }, error: null };
        if (table === "users") return { data: [], error: null };
        return { data: null, error: null };
      };
      const b: any = {
        select: () => b,
        insert: () => Promise.resolve({ error: null }),
        update: (p: Row) => ((q.op = "update"), (q.payload = p), b),
        eq: (k: string, v: any) => (q.filters.push([k, v]), b),
        in: () => b,
        order: () => b,
        limit: () => b,
        single: () => Promise.resolve(answer(true)),
        maybeSingle: () => Promise.resolve(answer(true)),
        then: (res: any, rej: any) => Promise.resolve(answer(false)).then(res, rej),
      };
      return b;
    },
  };
}

const verify = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => fakeDb() }));
vi.mock("@/lib/payoneer/client", () => ({
  verifyPayoneerWebhookSignature: (...a: any[]) => verify(...a),
}));
vi.mock("@/lib/pdf/invoice", () => ({ generateInvoicePDF: vi.fn() }));
vi.mock("@/lib/email", () => ({
  emailPaymentConfirmed: vi.fn(() => Promise.resolve()),
  emailNewOrderAlert: vi.fn(() => Promise.resolve()),
}));

const { POST } = await import("./route");

function completed() {
  return new NextRequest("http://localhost/api/webhooks/payoneer", {
    method: "POST",
    headers: { "x-payoneer-signature": "sig" },
    body: JSON.stringify({
      event_type: "PAYMENT_COMPLETED",
      status: "SUCCESS",
      payment_id: "pay_1",
      order_id: "o1",
      amount: "999",
      currency: "USD",
    }),
  });
}

const invoiceUpdates = () =>
  state.updates.filter((u) => u.table === "invoices" && u.payload.status === "paid");

describe("Payoneer webhook", () => {
  beforeEach(() => {
    state.invoices = [];
    state.updates = [];
    verify.mockReturnValue(true);
  });

  it("rejects a bad signature", async () => {
    verify.mockReturnValue(false);
    const res = await POST(completed());
    expect(res.status).toBe(401);
  });

  it("pays the unpaid invoice when an order has two", async () => {
    state.invoices = [
      {
        id: "inv_old",
        order_id: "o1",
        status: "paid",
        amount: 10,
        client_id: "c1",
        currency: "USD",
      },
      {
        id: "inv_new",
        order_id: "o1",
        status: "pending",
        amount: 25,
        client_id: "c1",
        currency: "USD",
      },
    ];
    const res = await POST(completed());
    expect(res.status).toBe(200);
    const paid = invoiceUpdates();
    expect(paid).toHaveLength(1);
    expect(paid[0].filters).toContainEqual(["id", "inv_new"]);
  });

  it("treats a redelivery as a no-op", async () => {
    state.invoices = [
      { id: "inv_1", order_id: "o1", status: "paid", amount: 25, client_id: "c1", currency: "USD" },
    ];
    const res = await POST(completed());
    expect(await res.json()).toMatchObject({ duplicate: true });
    expect(invoiceUpdates()).toHaveLength(0);
  });

  it("credits lifetime value from the invoice, not the payload", async () => {
    state.invoices = [
      {
        id: "inv_1",
        order_id: "o1",
        status: "pending",
        amount: 25,
        client_id: "c1",
        currency: "USD",
      },
    ];
    await POST(completed());
    const ltv = state.updates.find((u) => u.table === "clients");
    expect(ltv?.payload.ltv).toBe(25);
  });
});
