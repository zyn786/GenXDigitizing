import { describe, expect, it } from "vitest";
import { etaLabel, orderProgress } from "./order-progress";

describe("orderProgress", () => {
  it("folds internal statuses into four customer steps", () => {
    expect(orderProgress("submitted").step).toBe(0);
    expect(orderProgress("assigned")).toEqual({ step: 1, label: "Designing" });
    expect(orderProgress("in_progress")).toEqual({ step: 1, label: "Designing" });
    expect(orderProgress("review")).toEqual({ step: 2, label: "Quality check" });
    expect(orderProgress("approved")).toEqual({ step: 2, label: "Quality check" });
    expect(orderProgress("delivered")).toEqual({ step: 3, label: "Delivered" });
  });

  it("shows a revision as back in design", () => {
    expect(orderProgress("revision")).toEqual({ step: 1, label: "Revising" });
  });

  it("takes cancelled and refunded orders off the track", () => {
    expect(orderProgress("cancelled").step).toBe(-1);
    expect(orderProgress("refunded").label).toBe("Refunded");
  });
});

describe("etaLabel", () => {
  const now = Date.parse("2026-12-30T12:00:00Z");

  it("returns null without a usable deadline", () => {
    expect(etaLabel(null, now)).toBeNull();
    expect(etaLabel("not a date", now)).toBeNull();
  });

  it("rounds hours up inside a day", () => {
    expect(etaLabel("2026-12-30T12:20:00Z", now)).toBe("Due in 1h");
    expect(etaLabel("2026-12-30T17:30:00Z", now)).toBe("Due in 6h");
  });

  it("shows a date when more than a day away", () => {
    expect(etaLabel("2027-01-03T12:00:00Z", now)).toMatch(/^Due Jan [23]$/);
  });

  it("never says overdue", () => {
    expect(etaLabel("2026-12-30T11:00:00Z", now)).toBe("Finishing up");
  });
});
