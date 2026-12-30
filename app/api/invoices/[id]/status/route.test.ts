import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ invoice: null as null | { id: string; status: string } }));

vi.mock("@/lib/supabase/get-user", () => ({
  getAdminUser: async () => ({ id: "staff", role: "crm" }),
}));
vi.mock("@/lib/payments/settle", () => ({
  settleInvoice: vi.fn(async () => "paid"),
  refundInvoice: vi.fn(async () => {
    if (state.invoice?.status !== "paid") return { result: "not_refundable", changes: [] };
    state.invoice.status = "refunded";
    return { result: "refunded", changes: ["The plan has ended."] };
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "audit_logs") return { insert: async () => ({ error: null }) };
      let change: { status: string } | null = null;
      let allowed: string[] | null = null;
      let id = "";
      const query = {
        update: (c: { status: string }) => ((change = c), query),
        eq: (_: string, v: string) => ((id = v), query),
        in: (_: string, v: string[]) => ((allowed = v), query),
        select: () => query,
        maybeSingle: async () => ({ data: state.invoice?.id === id ? state.invoice : null }),
        then: (done: (r: unknown) => void) => {
          const inv = state.invoice;
          const hit = inv?.id === id && (!allowed || allowed.includes(inv.status));
          if (hit && change) inv!.status = change.status;
          done({ data: hit ? [{ id }] : [], error: null });
        },
      };
      return query;
    },
  }),
}));

import { PATCH } from "./route";

const change = (status: string, id = "i1") =>
  PATCH(
    new Request("http://test", { method: "PATCH", body: JSON.stringify({ status }) }) as never,
    { params: Promise.resolve({ id }) }
  );

describe("staff changing an invoice status", () => {
  beforeEach(() => {
    state.invoice = { id: "i1", status: "paid" };
  });

  it.each(["pending", "failed"])("does not move a paid invoice back to %s", async (status) => {
    expect((await change(status)).status).toBe(409);
    expect(state.invoice?.status).toBe("paid");
  });

  it("does not reopen a refunded invoice", async () => {
    state.invoice!.status = "refunded";
    expect((await change("pending")).status).toBe(409);
    expect(state.invoice?.status).toBe("refunded");
  });

  it("refunds a paid invoice, but not an unpaid one", async () => {
    expect((await change("refunded")).status).toBe(200);
    expect(state.invoice?.status).toBe("refunded");
    state.invoice!.status = "pending";
    expect((await change("refunded")).status).toBe(409);
  });

  it("marks an unpaid invoice failed, and reports a missing one", async () => {
    state.invoice!.status = "pending";
    expect((await change("failed")).status).toBe(200);
    expect((await change("failed", "nope")).status).toBe(404);
  });
});
