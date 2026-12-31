import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, any>;
const DAY = 86_400_000;
const tables: Record<string, Row[]> = {};
let failInsert = "";

const db = {
  from(table: string) {
    const f: ((r: Row) => boolean)[] = [];
    let patch: Row | null = null;
    const b: any = {
      select: () => b,
      order: () => b,
      update: (p: Row) => ((patch = p), b),
      eq: (k: string, v: any) => (f.push((r) => r[k] === v), b),
      in: (k: string, v: any[]) => (f.push((r) => v.includes(r[k])), b),
      not: (k: string) => (f.push((r) => r[k] != null), b),
      gte: (k: string, v: string) => (f.push((r) => Date.parse(r[k]) >= Date.parse(v)), b),
      ilike: (k: string, v: string) => (f.push((r) => r[k].startsWith(v.replace("%", ""))), b),
      insert: async (r: Row) => {
        if (r.client_id === failInsert) return { error: { message: "insert failed" } };
        tables[table].unshift({
          id: `i${tables[table].length + 1}`,
          created_at: new Date().toISOString(),
          ...r,
        });
        return { error: null };
      },
      then: (ok: any, no: any) => {
        const hit = tables[table].filter((r) => f.every((t) => t(r)));
        const data = hit.map((r) => ({ ...r }));
        if (patch) hit.forEach((r) => Object.assign(r, patch));
        return Promise.resolve({ data, error: null }).then(ok, no);
      },
    };
    return b;
  },
};

const renewing = vi.fn(async (..._: any[]) => ({ success: true }));
const unpaid = vi.fn(async (..._: any[]) => ({ success: true }));
const paused = vi.fn(async (..._: any[]) => ({ success: true }));
let authorized = true;
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => db }));
vi.mock("@/lib/plan-prices", () => ({ loadPlanPrices: async () => ({ starter: 49, pro: 289 }) }));
vi.mock("@/lib/cron-auth", () => ({ isAuthorizedCron: () => authorized }));
vi.mock("@/lib/notify-helpers", () => ({
  notifyUser: vi.fn(async () => {}),
  notifyRole: vi.fn(async () => {}),
}));
vi.mock("@/lib/email/subscription", () => ({
  emailPlanRenewing: (...a: any[]) => renewing(...a),
  emailPlanUnpaid: (...a: any[]) => unpaid(...a),
  emailPlanPaused: (...a: any[]) => paused(...a),
}));
const { GET } = await import("./route");

const start = Date.parse("2027-02-01T04:05:00Z");
const sub = (over: Row = {}): Row => ({
  id: "s1",
  client_id: "c1",
  plan: "starter",
  status: "active",
  designs_total: 10,
  designs_used: 4,
  designs_rolled_over: 0,
  current_period_end: new Date(start).toISOString(),
  clients: { user_id: "u1", company_name: "Shop", users: { email: "a@b.co" } },
  ...over,
});
const runOn = async (days: number) => {
  vi.setSystemTime(start + days * DAY);
  return GET({} as any);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.clearAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  authorized = true;
  failInsert = "";
  tables.invoices = [];
  tables.client_subscriptions = [sub()];
  return () => vi.useRealTimers();
});

describe("daily plan renewal", () => {
  it("bills once, adds no designs, and pauses and ends a plan nobody pays", async () => {
    const seen: string[] = [];
    for (let day = -5; day <= 31; day++) {
      expect((await runOn(day)).status).toBe(200);
      seen.push(tables.client_subscriptions[0].status);
    }
    expect(tables.invoices).toHaveLength(1);
    expect(tables.invoices[0]).toMatchObject({ amount: 49, status: "cancelled" });
    expect(renewing).toHaveBeenCalledTimes(1);
    expect(unpaid).toHaveBeenCalledTimes(3);
    expect(paused).toHaveBeenCalledTimes(1);
    expect([seen[11], seen[12], seen[34], seen[35]]).toEqual([
      "active",
      "paused",
      "paused",
      "expired",
    ]);
    expect(tables.client_subscriptions[0].designs_used).toBe(4);
  });

  it("bills the month after once the first is paid", async () => {
    await runOn(-3);
    tables.invoices[0].status = "paid";
    tables.client_subscriptions[0].current_period_end = new Date(start + 30 * DAY).toISOString();
    await runOn(10);
    expect(tables.invoices).toHaveLength(1);
    await runOn(27);
    expect(tables.invoices).toHaveLength(2);
  });

  it("carries on with the other plans when one fails, and reports it", async () => {
    failInsert = "c1";
    tables.client_subscriptions.push(sub({ id: "s2", client_id: "c2", plan: "pro" }));
    expect((await runOn(-2)).status).toBe(500);
    expect(tables.invoices.map((i) => i.client_id)).toEqual(["c2"]);
  });

  it("does nothing without the job key", async () => {
    authorized = false;
    expect((await runOn(-2)).status).toBe(401);
    expect(tables.invoices).toHaveLength(0);
  });
});
