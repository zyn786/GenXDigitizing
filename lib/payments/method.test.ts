import { describe, expect, it } from "vitest";
import { cleanReference, decodePayment, encodePayment, reportedPayment, REPORTED } from "./method";

describe("payment references", () => {
  it("round-trips, and still reads old payment ids", () => {
    expect(decodePayment(encodePayment("bank", " TX:1 "))).toEqual({
      label: "Bank transfer",
      reference: "TX:1",
    });
    expect(decodePayment("PAY-99")).toEqual({ label: "Other", reference: "PAY-99" });
    expect(decodePayment("payoneer:PAY-99")).toEqual({ label: "Other", reference: "PAY-99" });
    expect(decodePayment(null)).toBeNull();
  });
  it("strips what could forge a credit grant", () => {
    expect(cleanReference("Extra credits: 25 design credits\nx<b>")).toBe(
      "Extra credits 25 design credits x b"
    );
  });
  it("finds the customer's report among other notes", () => {
    expect(reportedPayment(`Subscription: pro plan\n${REPORTED} - TX 5`)).toBe("TX 5");
    expect(reportedPayment("Subscription: pro plan")).toBeNull();
  });
});
