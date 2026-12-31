import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "./utils";

describe("dates", () => {
  it("shows a dash for a missing or broken date", () => {
    for (const bad of [undefined, null, "", "not a date"]) {
      expect(formatDate(bad)).toBe("—");
      expect(formatDateTime(bad)).toBe("—");
    }
  });

  it("shows a real date", () => {
    expect(formatDate("2026-12-31T12:00:00Z")).toBe("Dec 31, 2026");
  });
});
