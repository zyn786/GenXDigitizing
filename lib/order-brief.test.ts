import { describe, expect, it } from "vitest";
import { notesForDesigner, orderBrief, orderFacts, placementText } from "./order-brief";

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

describe("orderFacts", () => {
  const order = {
    design_name: "Rebar",
    placement_notes: FORM,
    output_format: "DST",
    service_tiers: { label: "Standard Design", size_desc: "4 to 8 inch" },
  };

  it("shows the size the customer gave, and not only the price range", () => {
    expect(Object.fromEntries(orderFacts(order).facts)).toEqual({
      Design: "Rebar",
      Placement: "Left chest",
      Size: '2" wide',
      "File formats": "DST",
      Service: "Standard Design, 4 to 8 inch",
    });
    const edited = orderFacts({ ...order, width_inches: "3", height_inches: "1.5" });
    expect(Object.fromEntries(edited.facts).Size).toBe('3" × 1.5"');
  });

  it("keeps the phone number out of what designers and customers see", () => {
    const { facts, differs, text } = orderFacts(order);
    expect(JSON.stringify([facts, differs, text])).not.toContain("555");
  });

  it("points out where the order and the request disagree", () => {
    expect(orderFacts(order).differs).toEqual([]);
    expect(orderFacts({ ...order, design_name: "Logo", output_format: "PES" })).toMatchObject({
      differs: [
        ["Design in the request", "Rebar"],
        ["Format in the request", "DST"],
      ],
    });
    // Two files, two formats: the order's one format is not enough to go by.
    const two = FORM.replace("Please hurry", "2. b.png → requested output: EMB");
    expect(orderFacts({ ...order, placement_notes: two }).facts).toContainEqual(["b.png", "EMB"]);
  });
});

describe("notesForDesigner", () => {
  it("takes out the phone line and nothing else", () => {
    expect(notesForDesigner(FORM)).toBe(FORM.replace("Phone / WhatsApp: +1 555 0100\n", ""));
    expect(notesForDesigner(null)).toBeNull();
  });
});
