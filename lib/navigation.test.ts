import { describe, it, expect } from "vitest";
import { NAV_SECTIONS, PORTAL_HOME, notificationHref, salesCanOpen } from "./navigation";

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

  it("keeps the admin pages sales staff can open", () => {
    expect(notificationHref("/admin/leads", "crm")).toBe("/admin/leads");
    expect(notificationHref("/admin/leads?stage=won", "crm")).toBe("/admin/leads?stage=won");
    expect(notificationHref("/admin/clients/123", "crm")).toBe("/admin/clients/123");
    expect(notificationHref("/admin/reviews", "crm")).toBe("/admin/reviews");
  });

  it("drops links sales staff cannot open", () => {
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

  it("keeps old CRM (redirected), marketing and external links", () => {
    expect(notificationHref("/crm/leads", "crm")).toBe("/crm/leads");
    expect(notificationHref("/pricing", "crm")).toBe("/pricing");
    expect(notificationHref("https://example.com/x", "crm")).toBe("https://example.com/x");
  });
});

describe("salesCanOpen", () => {
  it("lets sales staff open every page in their own menu, and their home", () => {
    expect(salesCanOpen(PORTAL_HOME.crm)).toBe(true);
    for (const s of NAV_SECTIONS.crm)
      for (const i of s.items) expect(salesCanOpen(i.href)).toBe(true);
  });

  it("keeps every other admin page closed to them", () => {
    const sales = new Set(NAV_SECTIONS.crm.flatMap((s) => s.items.map((i) => i.href)));
    const adminOnly = NAV_SECTIONS.admin
      .flatMap((s) => s.items.map((i) => i.href))
      .filter((h) => !sales.has(h));
    expect(adminOnly).toContain("/admin/settings");
    for (const h of [...adminOnly, "/admin/orders/1", "/admin/leadsboard", "/client", "/designer"])
      expect(salesCanOpen(h)).toBe(false);
  });

  it("refuses when the path is unknown", () => {
    expect(salesCanOpen(null)).toBe(false);
    expect(salesCanOpen("")).toBe(false);
  });
});
