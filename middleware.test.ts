import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PORTAL_PATH_HEADER } from "@/lib/navigation";

let profile: { role: string; is_active: boolean } | null = null;

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: profile ? { id: "u1" } : null }, error: null }),
    },
    from: () => ({
      select: () => ({ eq: () => ({ single: async () => ({ data: profile }) }) }),
    }),
  }),
}));

const { middleware } = await import("./middleware");

/** Where the request ends up: a redirect path, a status, or "open". */
async function visit(path: string, headers: Record<string, string> = {}) {
  const res = await middleware(new NextRequest(`http://localhost${path}`, { headers }));
  const to = res.headers.get("location");
  if (to) return new URL(to).pathname;
  return res.status === 200 ? "open" : res.status;
}

beforeEach(() => {
  profile = null;
});

describe("portal access", () => {
  it("opens only the sales pages of the admin panel to sales staff", async () => {
    profile = { role: "crm", is_active: true };
    for (const p of ["leads", "clients", "messages", "reviews", "notifications"])
      expect(await visit(`/admin/${p}`)).toBe("open");
    for (const p of ["", "/orders", "/orders/1", "/settings", "/invoices", "/pricing", "/leadsx"])
      expect(await visit(`/admin${p}`)).toBe("/admin/leads");
    expect(await visit("/client")).toBe("/admin/leads");
    expect(await visit("/api/admin/anything")).toBe(403);
    expect(await visit("/api/crm/ai-draft")).toBe("open");
  });

  it("keeps customers and designers out of the admin panel", async () => {
    profile = { role: "client", is_active: true };
    expect(await visit("/admin/leads")).toBe("/client");
    expect(await visit("/client/invoices")).toBe("open");
    expect(await visit("/api/crm/ai-draft")).toBe(403);
    profile = { role: "designer", is_active: true };
    expect(await visit("/admin/leads")).toBe("/designer");
  });

  it("lets admins in everywhere, and nobody without an active account", async () => {
    profile = { role: "admin", is_active: true };
    expect(await visit("/admin/settings")).toBe("open");
    profile = { role: "crm", is_active: false };
    expect(await visit("/admin/leads")).toBe("/login");
    profile = null;
    expect(await visit("/admin/leads")).toBe("/login");
  });

  it("overwrites a path header sent by the browser", async () => {
    profile = { role: "admin", is_active: true };
    const res = await middleware(
      new NextRequest("http://localhost/admin/settings", {
        headers: { [PORTAL_PATH_HEADER]: "/admin/leads" },
      })
    );
    expect(res.headers.get(`x-middleware-request-${PORTAL_PATH_HEADER}`)).toBe("/admin/settings");
  });
});
