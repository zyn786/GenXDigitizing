import { describe, expect, it } from "vitest";
import { buildSalesReport, chartTop, reportStart, type PaidInvoice } from "./sales-report";

const NEW_YEAR = new Date("2027-01-01T00:30:00Z");
const paid = (paid_at: string | null, amount: number | string, over: Partial<PaidInvoice> = {}) =>
  ({
    paid_at,
    amount,
    client_id: "c1",
    clients: { company_name: "Shop" },
    orders: { service_tiers: { label: "Standard" } },
    ...over,
  }) as PaidInvoice;

describe("buildSalesReport", () => {
  it("still shows last year's sales on 1 January", () => {
    const report = buildSalesReport(
      [
        paid("2026-12-31T23:59:00Z", "30.00"),
        paid("2026-02-01T00:00:00Z", 8),
        paid("2026-01-31T23:59:00Z", 99),
        paid(null, 5),
      ],
      NEW_YEAR
    );
    expect(reportStart(NEW_YEAR).toISOString()).toBe("2026-02-01T00:00:00.000Z");
    expect(report.months).toHaveLength(12);
    expect(report.months[0]).toMatchObject({ label: "Feb", year: 2026, revenue: 8 });
    expect(report.months[10]).toMatchObject({ label: "Dec", year: 2026, revenue: 30 });
    expect(report.months[11]).toMatchObject({ label: "Jan", year: 2027, revenue: 0 });
    expect(report).toMatchObject({ revenue: 38, payments: 2, average: 19 });
  });

  it("adds services and clients up to the same total, largest first", () => {
    const report = buildSalesReport(
      [
        paid("2026-12-01T00:00:00Z", 8),
        paid("2026-12-02T00:00:00Z", 7),
        paid("2026-12-03T00:00:00Z", 59, {
          client_id: "c2",
          clients: { tier: "vip", users: { full_name: "Ann" } },
          orders: null,
        }),
        paid("2026-12-04T00:00:00Z", 0),
      ],
      NEW_YEAR
    );
    expect(report.services.map((s) => [s.label, s.count, s.value])).toEqual([
      ["Plans and other", 1, 59],
      ["Standard", 2, 15],
    ]);
    expect(report.clients.map((c) => [c.label, c.value, c.vip])).toEqual([
      ["Ann", 59, true],
      ["Shop", 15, false],
    ]);
    expect(report.revenue).toBe(74);
  });

  it("does not divide by zero", () => {
    expect(buildSalesReport([], NEW_YEAR)).toMatchObject({ revenue: 0, average: 0 });
  });
});

describe("chartTop", () => {
  it("rounds up to the next round number", () => {
    expect([0, 1, 98, 116, 100, 4300].map(chartTop)).toEqual([10, 2, 100, 200, 100, 5000]);
  });
});
