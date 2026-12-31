import { describe, expect, it } from "vitest";
import { orderBrief, placementText } from "./order-brief";

const FORM = `Reference: GX-1
Design: Rebar
Placement: left_chest
Format: DST
Size: 2" × "
Notes: Keep the edges clean

Format: any is fine really
Phone / WhatsApp: +1 555 0100
UPLOAD FAILED for: b.png (ask the customer to resend)
Uploaded Files:
Requested output formats (per file):
1. Rebar White.png → requested output: DST
Please hurry`;

describe("orderBrief", () => {
  it("reads the upload form's answers", () => {
    const { fields, fileFormats } = orderBrief(FORM);
    expect(fields).toMatchObject({
      Reference: "GX-1",
      Placement: "left_chest",
      Format: "DST",
      Size: '2" wide',
      "Phone / WhatsApp": "+1 555 0100",
      "UPLOAD FAILED for": "b.png (ask the customer to resend)",
    });
    expect(fileFormats).toEqual([{ name: "Rebar White.png", format: "DST" }]);
  });

  it("keeps every word the customer wrote", () => {
    expect(orderBrief(FORM).text).toBe(
      "Keep the edges clean\n\nFormat: any is fine really\nPlease hurry"
    );
  });

  it("leaves notes typed by hand alone", () => {
    const typed = "Design: bigger please\nSpeed: no rush";
    expect(orderBrief(typed)).toEqual({ fields: {}, fileFormats: [], text: typed });
    expect(orderBrief(null).text).toBe("");
  });
});

describe("placementText", () => {
  it("reads as words", () => {
    expect(placementText("left_chest")).toBe("Left chest");
    expect(placementText(undefined)).toBe("");
  });
});
