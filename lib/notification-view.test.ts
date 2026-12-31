import { describe, expect, it } from "vitest";
import type { Notification } from "@/types";
import { dayLabel, groupNotices, noticeText } from "./notification-view";

const n = (id: string, title: string, is_read = true, body = ""): Notification => ({
  id,
  title,
  body,
  is_read,
  user_id: "a",
  type: "sla_warning",
  created_at: "2026-10-22T10:00:00Z",
});

describe("notification wording", () => {
  it("says how late an order is in plain words", () => {
    const late = (body: string) => noticeText({ title: "SLA OVERDUE — OD-1", body });
    expect(late("91.1h overdue ·  · standard")).toEqual({
      title: "Late: OD-1",
      body: "4 days past the deadline.",
    });
    expect(late("13.1h overdue · Shop · rush · UNASSIGNED").body).toBe(
      "13 hours past the deadline. No designer yet."
    );
    expect(late("0.1h overdue · Shop · rush").body).toBe("Just passed the deadline.");
  });

  it("says how much time is left", () => {
    const soon = noticeText({ title: "SLA Warning — OD-1", body: "1.9h until deadline · x" });
    expect(soon).toEqual({ title: "Due soon: OD-1", body: "About 2 hours left." });
  });

  it("never mentions Payoneer in old payment lines", () => {
    const old = noticeText({
      title: "Payment link needed — OD-1",
      body: "Order delivered. Paste the Payoneer payment link before client can download files.",
    });
    expect(old.title).toBe("Waiting for payment: OD-1");
    expect(old.body).not.toMatch(/payoneer/i);
  });

  it("counts files properly and leaves other text alone", () => {
    const text = noticeText({ title: "QA Submission — OD-1", body: "a sent 1 file(s)." });
    expect(text).toEqual({ title: "Ready to check: OD-1", body: "a sent 1 file." });
    const mail = { title: "New email from a@b.test", body: "Re: cap — price" };
    expect(noticeText(mail)).toEqual(mail);
  });
});

describe("grouping", () => {
  it("shows one line per late order and keeps every id", () => {
    const list = groupNotices([
      n("1", "SLA OVERDUE — OD-1"),
      n("2", "Order cancelled — OD-1"),
      n("3", "SLA Urgent — OD-1", false),
      n("4", "SLA OVERDUE — OD-2"),
    ]);
    expect(list.map((x) => x.ids)).toEqual([["1", "3"], ["2"], ["4"]]);
    expect(list[0].is_read).toBe(false);
  });

  it("does not change what it was given", () => {
    const given = [n("1", "SLA OVERDUE — OD-1"), n("2", "SLA OVERDUE — OD-1", false)];
    groupNotices(given);
    expect(given[0].is_read).toBe(true);
  });
});

describe("day headings", () => {
  const now = new Date(2027, 0, 1, 9);
  it("names recent days and adds the year only when it differs", () => {
    expect(dayLabel(new Date(2027, 0, 1, 1).toISOString(), now)).toBe("Today");
    expect(dayLabel(new Date(2026, 11, 31, 23).toISOString(), now)).toBe("Yesterday");
    expect(dayLabel(new Date(2026, 9, 22).toISOString(), now)).toBe("October 22, 2026");
    expect(dayLabel("broken", now)).toBe("Earlier");
  });
});
