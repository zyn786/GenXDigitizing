import { describe, expect, it, vi } from "vitest";
import { isMissingFunction, releaseCredits, reserveCredits } from "./credit-reservation";

/**
 * In-memory stand-in for the database that behaves like migration 067:
 * each RPC is one atomic step, with an await before it so concurrent callers
 * interleave the way separate HTTP requests would.
 */
function fakeDb(opts: {
  remaining: number;
  balance: number;
  noConsume?: boolean;
  failRelease?: boolean;
}) {
  const state = { used: 0, total: opts.remaining, balance: opts.balance, calls: [] as string[] };
  const tick = () => new Promise((r) => setTimeout(r, Math.random() * 3));

  const db = {
    state,
    async rpc(fn: string, args: any) {
      await tick();
      state.calls.push(fn);
      if (fn === "consume_sub_credits") {
        if (opts.noConsume)
          return {
            data: null,
            error: { code: "PGRST202", message: "Could not find the function" },
          };
        if (!(args.p_amount > 0)) return { data: false, error: null };
        if (state.total - state.used >= args.p_amount) {
          state.used += args.p_amount;
          return { data: true, error: null };
        }
        return { data: false, error: null };
      }
      if (fn === "decrement_credit_balance") {
        if (!(args.p_amount > 0)) return { data: false, error: null };
        if (state.balance >= args.p_amount) {
          state.balance -= args.p_amount;
          return { data: true, error: null };
        }
        return { data: false, error: null };
      }
      if (fn === "decrement_sub_usage") {
        if (opts.failRelease) return { data: null, error: { message: "boom" } };
        state.used = Math.max(0, state.used - 1);
        return { data: null, error: null };
      }
      throw new Error("unexpected rpc " + fn);
    },
    from() {
      let pendingUpdate: any = null;
      const filters: Record<string, unknown> = {};
      const q: any = {
        select: () => q,
        update: (v: any) => ((pendingUpdate = v), q),
        eq: (k: string, v: unknown) => ((filters[k] = v), q),
        single: async () => ({ data: { credit_balance: state.balance }, error: null }),
        then(resolve: any) {
          // update().eq(id).eq(credit_balance).select()
          if (pendingUpdate && filters.credit_balance === state.balance) {
            state.balance = pendingUpdate.credit_balance;
            return resolve({ data: [{ id: "c1" }], error: null });
          }
          return resolve({ data: [], error: null });
        },
      };
      return q;
    },
  };
  return db;
}

const spend = (plan: number, extra = 0) => ({
  subscriptionId: "sub1",
  clientId: "c1",
  planCredits: plan,
  extraCredits: extra,
});

describe("reserveCredits", () => {
  it("reserves plan credits when enough remain", async () => {
    const db = fakeDb({ remaining: 3, balance: 0 });
    expect(await reserveCredits(db, spend(2))).toBe("reserved");
    expect(db.state.used).toBe(2);
  });

  it("refuses when plan credits are short and spends nothing", async () => {
    const db = fakeDb({ remaining: 1, balance: 0 });
    expect(await reserveCredits(db, spend(2))).toBe("short");
    expect(db.state.used).toBe(0);
  });

  it("STRESS: 50 simultaneous orders for 10 credits -> exactly 10 succeed", async () => {
    const db = fakeDb({ remaining: 10, balance: 0 });
    const results = await Promise.all(
      Array.from({ length: 50 }, () => reserveCredits(db, spend(1)))
    );
    expect(results.filter((r) => r === "reserved")).toHaveLength(10);
    expect(results.filter((r) => r === "short")).toHaveLength(40);
    expect(db.state.used).toBe(10);
  });

  it("STRESS: mixed plan + extra credits never overdraw either pool", async () => {
    const db = fakeDb({ remaining: 5, balance: 7 });
    const results = await Promise.all(
      Array.from({ length: 40 }, () => reserveCredits(db, spend(1, 1)))
    );
    const ok = results.filter((r) => r === "reserved").length;
    expect(db.state.used).toBe(ok);
    expect(db.state.balance).toBe(7 - ok);
    expect(db.state.used).toBeLessThanOrEqual(5);
    expect(db.state.balance).toBeGreaterThanOrEqual(0);
  });

  it("gives plan credits back when the extra balance is short", async () => {
    const db = fakeDb({ remaining: 5, balance: 0 });
    expect(await reserveCredits(db, spend(2, 1))).toBe("short");
    expect(db.state.used).toBe(0);
  });

  it("reports legacy when migration 067 is not applied", async () => {
    const db = fakeDb({ remaining: 5, balance: 0, noConsume: true });
    expect(await reserveCredits(db, spend(1))).toBe("legacy");
  });

  it("extra-only orders reserve without the new function", async () => {
    const db = fakeDb({ remaining: 0, balance: 3, noConsume: true });
    expect(await reserveCredits(db, spend(0, 2))).toBe("reserved");
    expect(db.state.balance).toBe(1);
  });
});

describe("releaseCredits", () => {
  it("returns both kinds of credit", async () => {
    const db = fakeDb({ remaining: 5, balance: 5 });
    await reserveCredits(db, spend(2, 3));
    expect(await releaseCredits(db, spend(2, 3))).toBe(true);
    expect(db.state.used).toBe(0);
    expect(db.state.balance).toBe(5);
  });

  it("reports a failed release", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const db = fakeDb({ remaining: 5, balance: 0, failRelease: true });
    await reserveCredits(db, spend(2));
    expect(await releaseCredits(db, spend(2))).toBe(false);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});

describe("isMissingFunction", () => {
  it("recognises PostgREST and Postgres codes", () => {
    expect(isMissingFunction({ code: "PGRST202" })).toBe(true);
    expect(isMissingFunction({ code: "42883" })).toBe(true);
    expect(isMissingFunction({ code: "23505" })).toBe(false);
    expect(isMissingFunction(null)).toBe(false);
  });
});
