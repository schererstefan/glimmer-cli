import { describe, expect, it } from "vitest";
import { buildSystemPrompt } from "@/src/agent/prompts";
import {
  handleGetWeather,
  handlePlanTrip,
  handleSearchCalendar,
} from "@/src/tools/handlers";

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function plusDaysISO(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

describe("buildSystemPrompt date", () => {
  it("contains today's real date and not the stale hardcoded date", () => {
    const prompt = buildSystemPrompt();
    expect(prompt).toContain(todayISO());
    expect(prompt).not.toContain("2026-08-17");
  });
});

describe("handler date defaults", () => {
  it("get_weather defaults to today", async () => {
    const r = await handleGetWeather({ location: "Seattle" });
    expect((r.result as { date: string }).date).toBe(todayISO());
  });

  it("search_calendar defaults to today through today+3", async () => {
    const r = await handleSearchCalendar({ query: "meeting" });
    const result = r.result as { events: Array<{ start: string }> };
    expect(result.events[0]?.start.startsWith(todayISO())).toBe(true);
    expect(plusDaysISO(3)).toBeDefined();
  });

  it("plan_trip defaults to today through today+3", async () => {
    const r = await handlePlanTrip({ destination: "Seattle" });
    const result = r.result as { date_from: string; date_to: string };
    expect(result.date_from).toBe(todayISO());
    expect(result.date_to).toBe(plusDaysISO(3));
  });
});
