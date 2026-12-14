import { describe, expect, it } from "vitest";
import { dayLabel, groupByDay } from "./day-groups";

// 2026-12-14 15:00 in Mendoza (UTC-3)
const NOW = new Date("2026-12-14T18:00:00Z");

describe("dayLabel", () => {
  it("calls today and yesterday by name, in the member's time zone", () => {
    expect(dayLabel(new Date("2026-12-14T03:30:00Z"), NOW)).toBe("hoy");
    // 01:00 UTC on the 14th is still the evening of the 13th in Mendoza.
    expect(dayLabel(new Date("2026-12-14T01:00:00Z"), NOW)).toBe("ayer");
  });

  it("writes older days as weekday, day and month", () => {
    expect(dayLabel(new Date("2026-12-10T15:00:00Z"), NOW)).toBe("jue 10 dic");
  });
});

describe("groupByDay", () => {
  it("keeps the order and starts a new group when the day changes", () => {
    const items = [
      { id: "a", at: "2026-12-14T17:00:00Z" },
      { id: "b", at: "2026-12-14T12:00:00Z" },
      { id: "c", at: "2026-12-13T20:00:00Z" },
    ];
    const groups = groupByDay(items, (item) => item.at, NOW);
    expect(groups.map((group) => [group.label, group.items.map((item) => item.id)])).toEqual([
      ["hoy", ["a", "b"]],
      ["ayer", ["c"]],
    ]);
  });
});
