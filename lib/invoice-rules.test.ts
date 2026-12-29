import { describe, expect, it } from "vitest";
import { initialInvoiceFields, needsPayment } from "./invoice-rules";

const NOW = Date.parse("2026-12-30T12:00:00Z");

describe("needsPayment", () => {
  it.each([
    [25, true],
    ["25.50", true],
    [0.01, true],
    [0, false],
    ["0", false],
    [null, false],
    [undefined, false],
    ["", false],
    [-5, false],
    [Number.NaN, false],
    ["abc", false],
    [Infinity, false],
  ])("needsPayment(%j) is %s", (price, expected) => {
    expect(needsPayment(price)).toBe(expected);
  });
});

describe("initialInvoiceFields", () => {
  it("leaves a priced order pending, due in 24h", () => {
    expect(initialInvoiceFields(18, NOW)).toEqual({
      amount: 18,
      status: "pending",
      due_at: "2026-12-31T12:00:00.000Z",
    });
  });

  it("settles a $0 (credit-paid) order straight away", () => {
    const f = initialInvoiceFields(0, NOW);
    expect(f.status).toBe("paid");
    expect(f.amount).toBe(0);
    expect(f).toMatchObject({ paid_at: "2026-12-30T12:00:00.000Z" });
    expect(f).not.toHaveProperty("due_at");
  });

  it("never writes a negative or non-numeric amount", () => {
    expect(initialInvoiceFields(-3, NOW).amount).toBe(0);
    expect(initialInvoiceFields("oops", NOW).amount).toBe(0);
    expect(initialInvoiceFields(null, NOW).status).toBe("paid");
  });
});
