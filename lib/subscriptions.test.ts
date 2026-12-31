import { describe, expect, it } from "vitest";
import { dropOlderRequests, requestedPlan, splitPlans } from "./subscriptions";

type Row = Record<string, any>;
function fakeDb(tables: Record<string, Row[]>) {
  return {
    from(table: string) {
      const f: ((r: Row) => boolean)[] = [];
      let patch: Row = {};
      const b: any = {
        update: (p: Row) => ((patch = p), b),
        eq: (k: string, v: any) => (f.push((r) => r[k] === v), b),
        neq: (k: string, v: any) => (f.push((r) => r[k] !== v), b),
        in: (k: string, v: any[]) => (f.push((r) => v.includes(r[k])), b),
        then: (ok: any) => {
          tables[table].filter((r) => f.every((t) => t(r))).forEach((r) => Object.assign(r, patch));
          return Promise.resolve({ error: null }).then(ok);
        },
      };
      return b;
    },
  };
}

describe("changing plans", () => {
  it("shows the running plan first, with the new one waiting", () => {
    const pro = { id: "2", status: "pending" };
    const starter = { id: "1", status: "active" };
    expect(splitPlans([pro, starter])).toEqual({ running: starter, waiting: pro });
    expect(splitPlans([pro])).toEqual({ running: null, waiting: pro });
    expect(splitPlans([{ status: "cancelled" }])).toEqual({ running: null, waiting: null });
  });

  it("knows a first invoice from a renewal", () => {
    expect(requestedPlan("Subscription: pro_max plan (80 designs/mo)")).toBe("pro_max");
    expect(requestedPlan("Subscription renewal: pro plan (50 designs/mo)")).toBeNull();
    expect(requestedPlan(null)).toBeNull();
  });

  it("replaces an unpaid request without touching the running plan or a paid invoice", async () => {
    const tables = {
      client_subscriptions: [
        { id: "run", client_id: "c1", status: "active" },
        { id: "old", client_id: "c1", status: "pending" },
        { id: "new", client_id: "c1", status: "pending" },
        { id: "else", client_id: "c2", status: "pending" },
      ],
      invoices: [
        { id: "i1", status: "pending" },
        { id: "i2", status: "paid" },
        { id: "i3", status: "pending" },
      ],
    };
    await dropOlderRequests(fakeDb(tables), "c1", "new", ["i1", "i2"]);
    expect(tables.client_subscriptions.map((s) => s.status)).toEqual([
      "active",
      "cancelled",
      "pending",
      "pending",
    ]);
    expect(tables.invoices.map((i) => i.status)).toEqual(["cancelled", "paid", "pending"]);
  });
});
