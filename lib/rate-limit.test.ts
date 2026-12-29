import { describe, expect, it } from "vitest";
import { MAX_KEYS, checkRateLimit, clientIp, rateLimitSize } from "./rate-limit";

describe("checkRateLimit", () => {
  it("allows up to max, then blocks until the window resets", () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(checkRateLimit("t-basic", "ip", 3, 1000, t)).toBe(true);
    expect(checkRateLimit("t-basic", "ip", 3, 1000, t + 10)).toBe(false);
    expect(checkRateLimit("t-basic", "ip", 3, 1000, t + 1001)).toBe(true);
  });

  it("keeps buckets and keys apart", () => {
    expect(checkRateLimit("t-a", "ip", 1, 1000, 0)).toBe(true);
    expect(checkRateLimit("t-a", "ip", 1, 1000, 1)).toBe(false);
    expect(checkRateLimit("t-b", "ip", 1, 1000, 1)).toBe(true);
    expect(checkRateLimit("t-a", "other", 1, 1000, 1)).toBe(true);
  });

  it("stays bounded under a flood of distinct keys (stress)", () => {
    const n = MAX_KEYS * 5;
    for (let i = 0; i < n; i++) checkRateLimit("t-flood", `ip-${i}`, 5, 60_000, 0);
    expect(rateLimitSize("t-flood")).toBeLessThanOrEqual(MAX_KEYS);
  });

  it("drops expired keys before evicting live ones", () => {
    for (let i = 0; i < MAX_KEYS; i++) checkRateLimit("t-expire", `old-${i}`, 5, 10, 0);
    // All of those expired at t=10; a newcomer at t=100 triggers the prune.
    checkRateLimit("t-expire", "new", 5, 10, 100);
    expect(rateLimitSize("t-expire")).toBe(1);
  });

  it("still blocks a known key after a flood of others", () => {
    checkRateLimit("t-hold", "attacker", 1, 60_000, 0);
    for (let i = 0; i < 100; i++) checkRateLimit("t-hold", `x-${i}`, 1, 60_000, 0);
    expect(checkRateLimit("t-hold", "attacker", 1, 60_000, 1)).toBe(false);
  });
});

describe("clientIp", () => {
  const h = (o: Record<string, string>) => new Headers(o);
  it("takes the first forwarded hop", () => {
    expect(clientIp(h({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
  });
  it("falls back to x-real-ip, then unknown", () => {
    expect(clientIp(h({ "x-real-ip": "5.6.7.8" }))).toBe("5.6.7.8");
    expect(clientIp(h({}))).toBe("unknown");
  });
  it("caps absurd header values", () => {
    expect(clientIp(h({ "x-forwarded-for": "a".repeat(5000) })).length).toBe(64);
  });
});
