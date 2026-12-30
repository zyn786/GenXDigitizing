import { afterEach, describe, expect, it, vi } from "vitest";
import { linkForAmount, paypalLink } from "./link";

afterEach(() => vi.unstubAllEnvs());

describe("PayPal payment link", () => {
  it("can be replaced or switched off, and only ever points at PayPal", () => {
    expect(paypalLink()).toMatch(/^https:\/\/py\.pl\//);
    vi.stubEnv("PAYPAL_PAYMENT_LINK", "https://paypal.me/example");
    expect(paypalLink()).toBe("https://paypal.me/example");
    for (const bad of ["off", "http://paypal.me/x", "https://paypal.me.evil.com/x"]) {
      vi.stubEnv("PAYPAL_PAYMENT_LINK", bad);
      expect(paypalLink()).toBeNull();
    }
  });

  it("adds the amount to a paypal.me link only", () => {
    expect(linkForAmount("https://paypal.me/example", 25, "USD")).toBe(
      "https://paypal.me/example/25.00USD"
    );
    expect(linkForAmount("https://py.pl/abc", 25, "USD")).toBe("https://py.pl/abc");
  });
});
