import { describe, expect, it } from "vitest";
import { addOnsFor, bestPlan, readReorder, reorderHref } from "./upsell";
import { PLAN_CONFIG } from "./plans";

describe("bestPlan", () => {
  it("suggests nothing when paying per design is as cheap", () => {
    expect(bestPlan(5, 7)).toBeNull();
    expect(bestPlan(8, 7)).toBeNull();
    expect(bestPlan(0, 7)).toBeNull();
    expect(bestPlan(20, 0)).toBeNull();
  });

  it("quotes the real plan price and saving", () => {
    expect(bestPlan(10, 7)).toMatchObject({ id: "starter", monthlyCost: 59, saving: 11, extra: 0 });
    // A price saved on the admin page wins over the built-in one.
    expect(bestPlan(10, 7, { starter: 49 })).toMatchObject({ monthlyCost: 49, saving: 21 });
    expect(bestPlan(30, 7)).toMatchObject({ id: "business", monthlyCost: 169, saving: 41 });
  });

  it("counts designs over the allowance instead of hiding them", () => {
    expect(bestPlan(20, 7)).toMatchObject({
      id: "starter",
      extra: 10,
      monthlyCost: 129,
      saving: 11,
    });
  });

  it("never picks a dearer option than any single plan", () => {
    for (let n = 1; n <= 120; n++) {
      const best = bestPlan(n, 7);
      const cost = best?.monthlyCost ?? n * 7;
      for (const p of Object.values(PLAN_CONFIG)) {
        expect(cost).toBeLessThanOrEqual(p.price + Math.max(0, n - p.designs) * 7);
      }
    }
  });
});

describe("addOnsFor", () => {
  const tiers = [
    { category: "digitizing", price: 7 },
    { category: "vector", price: "15" },
    { category: "vector", price: 8 },
  ];
  it("offers other services at their lowest live price, never one that is off sale", () => {
    expect(addOnsFor("digitizing", tiers).map((a) => [a.category, a.from])).toEqual([
      ["vector", 8],
    ]);
    expect(addOnsFor("vector", [])).toEqual([]);
  });
});

describe("reorder links", () => {
  it("round-trips, and rejects unknown categories and odd order numbers", () => {
    const href = reorderHref({ category: "vector", designName: "A & B", orderNumber: "GX-12" });
    expect(readReorder(new URLSearchParams(href.split("?")[1]))).toEqual({
      category: "vector",
      designName: "A & B",
      from: "GX-12",
    });
    expect(readReorder(new URLSearchParams("category=x&from=<b>"))).toEqual({
      category: null,
      designName: "",
      from: null,
    });
  });
});
