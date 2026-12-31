import { describe, expect, it } from "vitest";
import { groupTasks } from "./designer-tasks";
import { MOBILE_TABS, NAV_SECTIONS } from "./navigation";

const task = (id: string, status: string, sla_deadline: string | null) => ({
  id,
  status,
  sla_deadline,
});

describe("groupTasks", () => {
  it("puts the soonest deadline first and undated work last", () => {
    const { todo } = groupTasks([
      task("undated", "assigned", null),
      task("later", "in_progress", "2026-12-31T18:00:00Z"),
      task("sooner", "revision", "2026-12-31T09:00:00Z"),
      task("broken", "assigned", "not a date"),
    ]);
    expect(todo.map((t) => t.id)).toEqual(["sooner", "later", "undated", "broken"]);
  });

  it("keeps work being checked out of the to-do list", () => {
    const { todo, waiting } = groupTasks([
      task("checking", "review", "2026-12-31T01:00:00Z"),
      task("mine", "assigned", "2026-12-31T09:00:00Z"),
    ]);
    expect(todo.map((t) => t.id)).toEqual(["mine"]);
    expect(waiting.map((t) => t.id)).toEqual(["checking"]);
  });
});

describe("portal menus", () => {
  it("lists every page once and gives phones a way to the full menu", () => {
    for (const role of ["admin", "crm", "client", "designer"] as const) {
      const hrefs = NAV_SECTIONS[role].flatMap((s) => s.items.map((i) => i.href));
      expect(new Set(hrefs).size).toBe(hrefs.length);
      expect(MOBILE_TABS[role].some((t) => !t.href)).toBe(true);
    }
    expect(NAV_SECTIONS.admin.flatMap((s) => s.items)).toHaveLength(17);
    expect(NAV_SECTIONS.crm.flatMap((s) => s.items)).toHaveLength(5);
    expect(NAV_SECTIONS.client.flatMap((s) => s.items)).toHaveLength(8);
  });
});
