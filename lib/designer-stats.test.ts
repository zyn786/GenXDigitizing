import { describe, expect, it } from "vitest";
import { computeRevisionRates } from "./designer-stats";

describe("computeRevisionRates", () => {
  it("returns an empty map when there are no orders", () => {
    expect(computeRevisionRates([], [])).toEqual({});
  });

  it("counts only handed-in work in the denominator", () => {
    const rates = computeRevisionRates(
      [
        { id: "a", designer_id: "d1", status: "delivered" },
        { id: "b", designer_id: "d1", status: "delivered" },
        { id: "c", designer_id: "d1", status: "review" },
        { id: "d", designer_id: "d1", status: "in_progress" }, // not handed in yet
        { id: "e", designer_id: "d1", status: "assigned" },
      ],
      ["a"]
    );
    expect(rates).toEqual({ d1: 33.3 });
  });

  it("counts a revised order even if it is back in progress", () => {
    const rates = computeRevisionRates(
      [
        { id: "a", designer_id: "d1", status: "in_progress" },
        { id: "b", designer_id: "d1", status: "delivered" },
      ],
      ["a"]
    );
    expect(rates).toEqual({ d1: 50 });
  });

  it("gives 0 to designers with handed-in work and no revisions", () => {
    const rates = computeRevisionRates(
      [
        { id: "a", designer_id: "d1", status: "delivered" },
        { id: "b", designer_id: "d2", status: "revision" },
      ],
      ["b"]
    );
    expect(rates).toEqual({ d1: 0, d2: 100 });
  });

  it("ignores unassigned orders and revisions of unknown orders", () => {
    const rates = computeRevisionRates(
      [
        { id: "a", designer_id: null, status: "delivered" },
        { id: "b", designer_id: "d1", status: "delivered" },
      ],
      ["a", "zzz"]
    );
    expect(rates).toEqual({ d1: 0 });
  });
});
