import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { capturePayPalOrder, createPayPalOrder, verifyPayPalWebhook } from "./paypal";

let seen: { url: string; body: any; headers: any }[] = [];
let answer: (url: string) => Response;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

beforeEach(() => {
  seen = [];
  vi.stubEnv("PAYPAL_CLIENT_ID", `id-${Math.random()}`);
  vi.stubEnv("PAYPAL_CLIENT_SECRET", "s");
  vi.stubEnv("PAYPAL_WEBHOOK_ID", "WH");
  vi.stubEnv("PAYPAL_ENV", "sandbox");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: string, init: any) => {
    if (url.endsWith("/v1/oauth2/token")) return json({ access_token: "T", expires_in: 3600 });
    seen.push({ url, body: init.body && JSON.parse(init.body), headers: init.headers });
    return answer(url);
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const input = {
  invoiceId: "i1",
  invoiceNumber: "INV-1",
  description: "Left chest",
  amount: 7,
  currency: "USD",
  returnUrl: "https://x.test/r",
  cancelUrl: "https://x.test/c",
};

it("creates an order for the invoice amount and returns the approval link", async () => {
  answer = () =>
    json({
      id: "O",
      links: [
        { rel: "self", href: "no" },
        { rel: "payer-action", href: "https://paypal/go" },
      ],
    });
  expect(await createPayPalOrder(input)).toBe("https://paypal/go");
  expect(seen[0].url).toBe("https://api-m.sandbox.paypal.com/v2/checkout/orders");
  expect(seen[0].body.purchase_units[0]).toMatchObject({
    custom_id: "i1",
    amount: { currency_code: "USD", value: "7.00" },
  });
});

it("uses the live API unless sandbox is asked for", async () => {
  vi.stubEnv("PAYPAL_ENV", "");
  answer = () => json({ links: [{ rel: "payer-action", href: "u" }] });
  await createPayPalOrder(input);
  expect(seen[0].url).toMatch(/^https:\/\/api-m\.paypal\.com\//);
});

it("reads the existing capture when another request got there first", async () => {
  const order = {
    status: "COMPLETED",
    purchase_units: [
      {
        custom_id: "i1",
        payments: {
          captures: [
            { id: "C", status: "COMPLETED", amount: { value: "7.00", currency_code: "USD" } },
          ],
        },
      },
    ],
  };
  answer = (url) =>
    url.endsWith("/capture")
      ? json({ details: [{ issue: "ORDER_ALREADY_CAPTURED" }] }, 422)
      : json(order);
  expect(await capturePayPalOrder("O")).toMatchObject({ id: "C", invoiceId: "i1", amount: "7.00" });
});

describe("webhook signature", () => {
  const headers = new Headers(
    ["auth-algo", "cert-url", "transmission-id", "transmission-sig", "transmission-time"].map(
      (h): [string, string] => [`paypal-${h}`, "v"]
    )
  );
  it("trusts PayPal's answer only", async () => {
    answer = () => json({ verification_status: "SUCCESS" });
    expect(await verifyPayPalWebhook(headers, {})).toBe(true);
    answer = () => json({ verification_status: "FAILURE" });
    expect(await verifyPayPalWebhook(headers, {})).toBe(false);
  });
  it("refuses unsigned requests and an unset webhook id without calling PayPal", async () => {
    expect(await verifyPayPalWebhook(new Headers(), {})).toBe(false);
    vi.stubEnv("PAYPAL_WEBHOOK_ID", "");
    expect(await verifyPayPalWebhook(headers, {})).toBe(false);
    expect(seen).toHaveLength(0);
  });
});
