import { describe, expect, it } from "vitest";
import { planHistory } from "./plan-history";

const sub = (over: object) => ({
  id: "s",
  plan: "starter",
  status: "active",
  created_at: "2026-12-01T12:00:00Z",
  current_period_start: "2026-12-02T12:00:00Z",
  ...over,
});

describe("planHistory", () => {
  it("shows when a plan was asked for if it never started", () => {
    const [row] = planHistory([sub({ status: "cancelled", current_period_start: null })], []);
    expect(row.detail).toBe("Requested Dec 1, 2026");
    expect(row.title).toBe("Starter plan");
  });

  it("does not call a waiting plan started", () => {
    expect(planHistory([sub({ status: "pending" })], [])[0].detail).toMatch(/^Requested/);
  });

  it("says why a plan ended", () => {
    const [row] = planHistory(
      [sub({ status: "cancelled", cancellation_reason: "plan_change" })],
      []
    );
    expect(row.detail).toBe("Started Dec 2, 2026 · Changed plan");
  });

  it("adds credit packs, newest first, and skips other invoices", () => {
    const invoices = [
      { id: "a", notes: "Order", amount: 5, status: "paid", created_at: "2026-12-30T12:00:00Z" },
      {
        id: "b",
        notes: "Extra credits: 10 design credits",
        amount: "45",
        status: "paid",
        created_at: "2026-12-20T12:00:00Z",
      },
    ];
    const rows = planHistory([sub({})], invoices);
    expect(rows.map((r) => r.id)).toEqual(["b", "s"]);
    expect(rows[0]).toMatchObject({
      title: "10 extra credits",
      detail: "$45 · Dec 20, 2026",
      state: "Added",
    });
  });
});
