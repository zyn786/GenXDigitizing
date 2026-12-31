import { describe, expect, it } from "vitest";
import { DAY, billDue, daysToPause, renewalPlan, renewalStep, type Bill } from "./plan-renewal";

const END = Date.parse("2027-02-01T00:00:00Z");
const at = (days: number) => END + days * DAY;
const sub = (status = "active") => ({ status, current_period_end: new Date(END).toISOString() });
const bill = (over: Partial<Bill> = {}): Bill => ({
  status: "pending",
  due_at: new Date(END).toISOString(),
  notes: "Subscription renewal: pro plan (50 designs/mo) — $289/month",
  created_at: new Date(at(-3)).toISOString(),
  ...over,
});

describe("plan renewal", () => {
  it("bills once, three days before the month ends", () => {
    expect(renewalStep(sub(), null, at(-3.1))).toBeNull();
    expect(renewalStep(sub(), null, at(-3))).toBe("bill");
    expect(renewalStep(sub(), bill(), at(-2))).toBeNull();
  });

  it("reminds, pauses and ends a plan that stays unpaid", () => {
    expect(renewalStep(sub(), bill(), at(3))).toBeNull();
    expect(renewalStep(sub(), bill(), at(4))).toBe("remind");
    expect(renewalStep(sub(), bill(), at(7))).toBe("pause");
    expect(renewalStep(sub("paused"), bill(), at(8))).toBeNull();
    expect(renewalStep(sub("paused"), bill(), at(30))).toBe("end");
    expect(daysToPause(bill(), at(4))).toBe(3);
    expect(daysToPause(bill(), at(6.9))).toBe(1);
  });

  it("never punishes a paid or reported invoice", () => {
    const reported = bill({ notes: bill().notes + "\nCustomer reports payment sent - TX 1" });
    for (const b of [bill({ status: "paid" }), reported]) {
      for (const status of ["active", "paused"]) {
        expect(renewalStep(sub(status), b, at(40))).toBeNull();
      }
    }
  });

  it("bills a plan that ended long ago before pausing it", () => {
    expect(renewalStep(sub(), null, at(60))).toBe("bill");
    expect(billDue(sub(), at(60))).toBe(at(60));
    const late = bill({ due_at: new Date(at(60)).toISOString() });
    expect(renewalStep(sub(), late, at(62))).toBeNull();
    expect(renewalStep(sub(), late, at(67))).toBe("pause");
  });

  it("leaves a plan alone while a cancellation is being checked", () => {
    expect(renewalStep(sub("cancellation_requested"), null, at(10))).toBeNull();
  });

  it("reads the plan of a renewal invoice only", () => {
    expect(renewalPlan(bill().notes)).toBe("pro");
    expect(renewalPlan("Subscription: pro plan (50 designs/mo)")).toBeNull();
  });
});
