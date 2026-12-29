import { describe, expect, it } from "vitest";
import { CREDIT_PACKS, findCreditPack } from "./credit-packs";

describe("findCreditPack", () => {
  it("finds each listed pack by its credit count", () => {
    for (const p of CREDIT_PACKS) expect(findCreditPack(p.count)).toBe(p);
    expect(findCreditPack("10")?.price).toBe(45);
  });

  it("rejects any count that is not a pack (forged requests)", () => {
    for (const bad of [0, 1, 6, 1000, -5, 5.5, "abc", null, undefined, {}]) {
      expect(findCreditPack(bad)).toBeNull();
    }
  });

  it("never prices a pack at zero or below", () => {
    for (const p of CREDIT_PACKS) expect(p.price).toBeGreaterThan(0);
  });
});
