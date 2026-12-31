import { describe, expect, it } from "vitest";
import { customersToWinBack, emailedAddresses, winBackDraft } from "./win-back";
import { INACTIVE_CLIENT_DAYS } from "./lead-timing";

const NOW = Date.parse("2026-12-31T12:00:00Z");
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
const client = (over = {}) => ({
  id: "c1",
  company_name: "Flying T",
  ltv: "60.00",
  users: { full_name: "Terry Hill", email: "Terry@Example.com" },
  orders: [{ created_at: ago(74), status: "delivered" }],
  ...over,
});
const none = new Set<string>();

describe("customersToWinBack", () => {
  it("lists a customer who has gone quiet", () => {
    expect(customersToWinBack([client()], none, NOW)).toEqual([
      { clientId: "c1", name: "Flying T", daysSince: 74, orders: 1, spent: 60 },
    ]);
  });

  it("goes by the latest order", () => {
    const orders = [{ created_at: ago(200) }, { created_at: ago(INACTIVE_CLIENT_DAYS - 1) }];
    expect(customersToWinBack([client({ orders })], none, NOW)).toEqual([]);
  });

  it("ignores cancelled orders, and people who only ever cancelled", () => {
    const orders = [{ created_at: ago(90), status: "cancelled" }];
    expect(customersToWinBack([client({ orders })], none, NOW)).toEqual([]);
  });

  it("leaves out anyone just emailed, whatever the letter case", () => {
    const emailed = emailedAddresses([{ to_email: "a@b.co, TERRY@example.com" }]);
    expect(customersToWinBack([client()], emailed, NOW)).toEqual([]);
  });

  it("leaves out customers with no email", () => {
    expect(customersToWinBack([client({ users: null })], none, NOW)).toEqual([]);
  });
});

describe("winBackDraft", () => {
  it("greets by first name, or plainly without one", () => {
    expect(winBackDraft("Terry Hill").message).toMatch(/^Hi Terry,\n/);
    expect(winBackDraft(null).message).toMatch(/^Hi,\n/);
  });
});
