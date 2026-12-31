import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, any>;
const HOUR = 3_600_000;
const start = Date.parse("2027-02-01T00:00:00Z");
let orders: Row[] = [];
let sent: { title: string; at: number }[] = [];
let countError: Row | null = null;

const db = {
  from(table: string) {
    let title = "";
    let since = 0;
    let before = Infinity;
    const b: any = {
      select: () => b,
      in: () => b,
      not: () => b,
      order: () => b,
      eq: (_: string, v: string) => ((title = v), b),
      gte: (_: string, v: string) => ((since = Date.parse(v)), b),
      lte: (_: string, v: string) => ((before = Date.parse(v)), b),
      then: (ok: any, no: any) =>
        Promise.resolve(
          table === "orders"
            ? { data: orders.filter((o) => Date.parse(o.sla_deadline) <= before), error: null }
            : countError
              ? { count: null, error: countError }
              : {
                  count: sent.filter((n) => n.title === title && n.at >= since).length,
                  error: null,
                }
        ).then(ok, no),
    };
    return b;
  },
};

const role = vi.fn(async (_: string, n: Row) => void sent.push({ title: n.title, at: Date.now() }));
const owner = vi.fn(async (_: Row) => ({ sent: 1, failed: 0 }));
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => db }));
vi.mock("@/lib/cron-auth", () => ({ isAuthorizedCron: () => true }));
vi.mock("@/lib/email", () => ({ emailSLAWarning: vi.fn(async () => ({ success: true })) }));
vi.mock("@/lib/notify-helpers", () => ({
  notifyUser: vi.fn(async () => {}),
  notifyRole: (r: string, n: Row) => role(r, n),
}));
vi.mock("@/lib/whatsapp/alerts", () => ({ alertOwner: (a: Row) => owner(a) }));
const { GET } = await import("./route");

const order = (n: number): Row => ({
  id: "o" + n,
  order_number: "GX" + n,
  sla_deadline: new Date(start).toISOString(),
  turnaround: "standard",
  status: "assigned",
  designers: { users: { id: "d1", full_name: "Dee", email: "d@b.co" } },
  clients: { company_name: "Shop" },
});
const runAt = (hours: number) => {
  vi.setSystemTime(start + hours * HOUR);
  return GET({} as any);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.clearAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  orders = [order(1), order(2)];
  sent = [];
  countError = null;
  return () => vi.useRealTimers();
});

describe("late order reminders", () => {
  it("repeats every 6 hours on the first day, then once a day in one message", async () => {
    orders = [order(1)];
    for (let h = 0.5; h <= 24; h += 0.5) await runAt(h);
    expect(role.mock.calls.length).toBeLessThanOrEqual(5);
    expect(owner.mock.calls.length).toBe(role.mock.calls.length);
    owner.mockClear();
    for (let h = 24.5; h <= 24 * 8; h += 0.5) await runAt(h);
    expect(owner.mock.calls.length).toBeGreaterThanOrEqual(6);
    expect(owner.mock.calls.length).toBeLessThanOrEqual(8);
  });

  it("puts old late orders in one WhatsApp message", async () => {
    await runAt(72);
    expect(owner).toHaveBeenCalledTimes(1);
    expect(owner.mock.calls[0][0]).toMatchObject({
      title: "2 late orders",
      lines: ["GX1: 3d late", "GX2: 3d late"],
    });
  });

  it("sends nothing when it cannot see what was already sent", async () => {
    countError = { message: "down" };
    expect((await runAt(72)).status).toBe(500);
    expect(owner).not.toHaveBeenCalled();
  });
});
