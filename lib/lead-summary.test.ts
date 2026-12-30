import { expect, it } from "vitest";
import { summariseLeads } from "./lead-stages";

const now = Date.parse("2026-12-31T12:00:00Z");
const lead = (stage: string, daysAgo: number, deal_value: number | null = null) => ({
  stage,
  deal_value,
  created_at: new Date(now - daysAgo * 86_400_000).toISOString(),
});

it("counts open leads, their value and the win rate", () => {
  const s = summariseLeads(
    [
      lead("lead", 1, 50),
      lead("quote_sent", 9, 100),
      lead("won", 3, 900),
      lead("lost", 20),
      lead("won", 30),
    ],
    now
  );
  expect(s).toEqual({
    byStage: { lead: 1, quote_sent: 1, won: 2, lost: 1 },
    newThisWeek: 2,
    open: 2,
    openValue: 150,
    winRate: 67,
  });
});

it("has no win rate until a lead closes", () => {
  expect(summariseLeads([lead("lead", 1)], now).winRate).toBeNull();
  expect(summariseLeads([], now).open).toBe(0);
});
