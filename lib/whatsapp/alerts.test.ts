import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { alertCustomer, alertOwner, formatOwnerAlert, ownerNumbers } from "./alerts";
import { templateParam } from "./send";

const calls: any[] = [];
let respond: (body: any) => Response;

beforeEach(() => {
  calls.length = 0;
  respond = () => new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] }));
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "t");
  vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "1");
  vi.stubEnv("WHATSAPP_ADMIN_NUMBER", "+92 300 1234567, 18302102135");
  vi.stubEnv("WHATSAPP_OWNER_TEMPLATE", "");
  vi.stubEnv("WHATSAPP_CUSTOMER_TEMPLATE", "");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://example.test/");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (_url: string, init: any) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    return respond(body);
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const dbWith = (data: any, error: any = null) => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error }) }) }) }),
});

describe("owner alerts", () => {
  it("reads several numbers, tidies them and drops duplicates and junk", () => {
    expect(ownerNumbers("+92 300 1234567; 923001234567, abc,")).toEqual(["923001234567"]);
  });

  it("drops empty lines and links to the portal", () => {
    const { text } = formatOwnerAlert({
      title: "New order",
      lines: ["$7", null, false],
      path: "/admin/orders",
    });
    expect(text).toBe("*New order*\n$7\nhttps://example.test/admin/orders");
  });

  it("sends to every number as text when no template is set", async () => {
    expect(await alertOwner({ title: "Hi" })).toEqual({ sent: 2, failed: 0 });
    expect(calls.map((c) => c.type)).toEqual(["text", "text"]);
  });

  it("uses the template when set, and falls back to text if Meta refuses it", async () => {
    vi.stubEnv("WHATSAPP_ADMIN_NUMBER", "923001234567");
    vi.stubEnv("WHATSAPP_OWNER_TEMPLATE", "owner_alert");
    respond = (b) =>
      b.type === "template"
        ? new Response(JSON.stringify({ error: { code: 132001, message: "no template" } }), {
            status: 404,
          })
        : new Response("{}");
    expect(await alertOwner({ title: "Hi", lines: ["a", "b"] })).toEqual({ sent: 1, failed: 0 });
    expect(calls.map((c) => c.type)).toEqual(["template", "text"]);
    expect(calls[0].template.components[0].parameters[1].text).toBe("a · b · ".replace(/ · $/, ""));
  });

  it("never throws when the network is down", async () => {
    respond = () => {
      throw new Error("offline");
    };
    expect(await alertOwner({ title: "Hi" })).toEqual({ sent: 0, failed: 2 });
  });
});

describe("template parameters", () => {
  it("has no newline, tab or long run of spaces, and is never empty", () => {
    expect(templateParam("a\n\nb\tc      d")).toBe("a · b c d");
    expect(templateParam("  ")).toBe("-");
    expect(templateParam("x".repeat(900)).length).toBe(600);
  });
});

describe("customer updates", () => {
  const input = {
    clientId: "c1",
    name: "Ayesha Khan",
    orderNumber: "GX-1",
    update: "paid" as const,
  };

  it("sends nothing without an approved template", async () => {
    expect(await alertCustomer(dbWith({}), input)).toBe("not_configured");
  });

  it("sends nothing without consent, even when a number is stored", async () => {
    vi.stubEnv("WHATSAPP_CUSTOMER_TEMPLATE", "order_update");
    const db = dbWith({ whatsapp_number: "923001234567", whatsapp_opt_in_at: null });
    expect(await alertCustomer(db, input)).toBe("not_opted_in");
    expect(calls).toHaveLength(0);
  });

  it("sends once the customer opted in", async () => {
    vi.stubEnv("WHATSAPP_CUSTOMER_TEMPLATE", "order_update");
    const db = dbWith({ whatsapp_number: "923001234567", whatsapp_opt_in_at: "2026-12-30" });
    expect(await alertCustomer(db, input)).toBe("sent");
    expect(calls[0].template.components[0].parameters.map((p: any) => p.text)).toEqual([
      "Ayesha",
      "GX-1",
      "Payment received. Your files are ready to download",
    ]);
  });

  it("stays quiet before migration 070", async () => {
    vi.stubEnv("WHATSAPP_CUSTOMER_TEMPLATE", "order_update");
    const db = dbWith(null, { message: "column clients.whatsapp_number does not exist" });
    expect(await alertCustomer(db, input)).toBe("not_configured");
  });
});
