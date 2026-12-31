import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

type Row = Record<string, any>;
const tables: Record<string, Row[]> = {};
let signedIn: string | null = null;

/** In-memory stand-in that applies filters, so who sees and changes what is real. */
const db = {
  from(table: string) {
    const filters: ((r: Row) => boolean)[] = [];
    let patch: Row | null = null;
    const run = () => {
      const hit = (tables[table] ?? []).filter((r) => filters.every((f) => f(r)));
      if (patch) hit.forEach((r) => Object.assign(r, patch));
      return { data: hit, count: hit.length, error: null };
    };
    const b: any = {
      select: () => b,
      order: () => b,
      limit: () => b,
      update: (p: Row) => ((patch = p), b),
      eq: (k: string, v: any) => (filters.push((r) => r[k] === v), b),
      insert: async (r: Row) => (tables[table].push({ is_read: false, ...r }), { error: null }),
      maybeSingle: async () => ({ data: run().data[0] ?? null }),
      then: (ok: any, no: any) => Promise.resolve(run()).then(ok, no),
    };
    return b;
  },
};
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => db,
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: signedIn ? { id: signedIn } : null } }) },
  }),
}));
const notifyRole = vi.fn(async (..._: any[]) => {});
const notifyUser = vi.fn(async (..._: any[]) => {});
const alertOwner = vi.fn(async (..._: any[]) => {});
const email = vi.fn(async (..._: any[]) => {});
vi.mock("@/lib/notify-server", () => ({
  notifyRole: (...a: any[]) => notifyRole(...a),
  notifyUser: (...a: any[]) => notifyUser(...a),
}));
vi.mock("@/lib/whatsapp/alerts", () => ({ alertOwner: (...a: any[]) => alertOwner(...a) }));
vi.mock("@/lib/email", () => ({ emailOrderMessage: (...a: any[]) => email(...a) }));

const { POST, PATCH } = await import("@/app/api/orders/[id]/messages/route");
const props = (id = "o1") => ({ params: Promise.resolve({ id }) });
const send = (text: unknown, id?: string) =>
  POST(
    new NextRequest("http://localhost/x", { method: "POST", body: JSON.stringify({ text }) }),
    props(id)
  );
const read = () => PATCH(new NextRequest("http://localhost/x", { method: "PATCH" }), props());

beforeEach(() => {
  vi.clearAllMocks();
  const user = (id: string, role: string, is_active = true) => ({ id, role, is_active });
  tables.users = [
    user("admin", "admin"),
    user("ann", "client"),
    user("bob", "client"),
    user("dan", "designer"),
    user("off", "admin", false),
  ];
  const users = { full_name: "Ann", email: "ann@example.com" };
  tables.orders = [
    { id: "o1", order_number: "GX-1", clients: { user_id: "ann", users } },
    { id: "o2", order_number: "GX-2", clients: { user_id: null, users: null } },
  ];
  tables.messages = [];
});

describe("order messages", () => {
  it("is closed to everyone but the order's customer and active admins", async () => {
    for (const [who, status] of [
      [null, 401],
      ["bob", 404],
      ["dan", 404],
      ["off", 404],
    ] as const) {
      signedIn = who;
      expect((await send("Hello")).status).toBe(status);
      expect((await read()).status).toBe(status);
    }
    signedIn = "ann";
    expect((await send("Hello", "nope")).status).toBe(404);
    expect(tables.messages).toEqual([]);
  });

  it("carries a customer's message to us", async () => {
    signedIn = "ann";
    expect((await send("  Any news?  ")).status).toBe(200);
    expect(tables.messages).toMatchObject([
      { from_user: "ann", to_user: "admin", order_id: "o1", body: "Any news?" },
    ]);
    expect(notifyRole).toHaveBeenCalledWith("admin", expect.objectContaining({ type: "message" }));
    expect(email).not.toHaveBeenCalled();
  });

  it("emails the customer once until they have read it", async () => {
    signedIn = "admin";
    await send("Which size?");
    await send("And which color?");
    expect(notifyUser).toHaveBeenCalledTimes(2);
    expect(email).toHaveBeenCalledTimes(1);
    signedIn = "ann";
    await read();
    signedIn = "admin";
    await send("Thank you");
    expect(email).toHaveBeenCalledTimes(2);
  });

  it("marks only the other side's messages as read", async () => {
    tables.messages = [
      { order_id: "o1", from_user: "ann", to_user: "admin", is_read: false },
      { order_id: "o1", from_user: "admin", to_user: "ann", is_read: false },
      { order_id: "o1", from_user: "admin", to_user: "dan", is_read: false },
    ];
    signedIn = "ann";
    await read();
    expect(tables.messages.map((m) => m.is_read)).toEqual([false, true, false]);
    signedIn = "admin";
    await read();
    expect(tables.messages.map((m) => m.is_read)).toEqual([true, true, false]);
  });

  it("refuses empty, oversized and undeliverable messages", async () => {
    signedIn = "admin";
    expect((await send("   ")).status).toBe(400);
    expect((await send({ a: 1 })).status).toBe(400);
    expect((await send("x".repeat(2001))).status).toBe(400);
    expect((await send("Hello", "o2")).status).toBe(422);
    expect(tables.messages).toEqual([]);
  });
});
