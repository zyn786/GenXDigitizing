import { describe, expect, it } from "vitest";
import { changeRequests } from "./order-changes";

describe("changeRequests", () => {
  it("shows each request once and leaves old chat out", () => {
    const body =
      "Revision Requested\n\nOrder: GX-1\nClient: Ann\n\nDetails: Thicker text\n\nand darker";
    const at = "2027-01-01T10:00:00Z";
    const later = "2027-01-02T10:00:00Z";
    const text = "Thicker text\n\nand darker";
    expect(
      changeRequests([
        { id: "1", body, created_at: at },
        { id: "2", body, created_at: at },
        { id: "3", body: "Hello, any news?", created_at: at },
        { id: "4", body: null, created_at: at },
        { id: "5", body, created_at: later },
      ])
    ).toEqual([
      { id: "1", text, created_at: at },
      { id: "5", text, created_at: later },
    ]);
  });
});
