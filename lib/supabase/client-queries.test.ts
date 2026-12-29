import { describe, expect, it, vi } from "vitest";

// client-queries imports the server Supabase helpers; isOrderPaid needs none of them.
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(), createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/admin-queries", () => ({ getDesignerTurnaroundHours: vi.fn() }));
vi.mock("@/lib/storage", () => ({
  extractS3Key: vi.fn(),
  isS3Key: vi.fn(),
  normalizeStoragePath: vi.fn(),
  signLegacyS3: vi.fn(),
  signStorageUrl: vi.fn(),
}));

const { isOrderPaid } = await import("./client-queries");

describe("isOrderPaid", () => {
  it("reads a one-to-one invoice object", () => {
    expect(isOrderPaid({ status: "paid" })).toBe(true);
    expect(isOrderPaid({ status: "pending" })).toBe(false);
  });

  it("reads the array PostgREST returns once order_id is not unique", () => {
    expect(isOrderPaid([{ status: "paid" }])).toBe(true);
    expect(isOrderPaid([{ status: "pending" }])).toBe(false);
  });

  it("treats a missing invoice as unpaid", () => {
    expect(isOrderPaid(null)).toBe(false);
    expect(isOrderPaid([])).toBe(false);
    expect(isOrderPaid(undefined)).toBe(false);
  });
});
