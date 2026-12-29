import { describe, it, expect } from "vitest";
import { notificationHref } from "./navigation";

describe("notificationHref", () => {
  it("returns null for a missing link", () => {
    expect(notificationHref(null, "crm")).toBeNull();
    expect(notificationHref(undefined, "admin")).toBeNull();
    expect(notificationHref("", "crm")).toBeNull();
  });

  it("leaves every link alone for non-crm roles", () => {
    expect(notificationHref("/admin/orders/abc", "admin")).toBe("/admin/orders/abc");
    expect(notificationHref("/client/invoices", "client")).toBe("/client/invoices");
    expect(notificationHref("/admin/leads", undefined)).toBe("/admin/leads");
  });

  it("maps admin pages that have a CRM equivalent", () => {
    expect(notificationHref("/admin/leads", "crm")).toBe("/crm/leads");
    expect(notificationHref("/admin/leads?stage=won", "crm")).toBe("/crm/leads");
    expect(notificationHref("/admin/clients", "crm")).toBe("/crm/contacts");
    expect(notificationHref("/admin/clients/123", "crm")).toBe("/crm/contacts");
    expect(notificationHref("/admin/reviews", "crm")).toBe("/crm/reviews");
  });

  it("drops links CRM cannot open", () => {
    expect(notificationHref("/admin/orders/abc", "crm")).toBeNull();
    expect(notificationHref("/admin/email", "crm")).toBeNull();
    expect(notificationHref("/admin", "crm")).toBeNull();
    expect(notificationHref("/client/invoices", "crm")).toBeNull();
    expect(notificationHref("/designer/tasks", "crm")).toBeNull();
  });

  it("does not treat look-alike prefixes as a match", () => {
    expect(notificationHref("/admin/leadsboard", "crm")).toBeNull();
    expect(notificationHref("/administrator", "crm")).toBe("/administrator");
  });

  it("keeps CRM, marketing and external links", () => {
    expect(notificationHref("/crm/leads", "crm")).toBe("/crm/leads");
    expect(notificationHref("/pricing", "crm")).toBe("/pricing");
    expect(notificationHref("https://example.com/x", "crm")).toBe("https://example.com/x");
  });
});
