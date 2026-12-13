import { describe, expect, it } from "vitest";
import { DEFAULT_REPEAT_WEEKLY_COUNT, generateWeeklyOccurrences } from "./repeat";

describe("generateWeeklyOccurrences", () => {
  it("defaults to 8 occurrences", () => {
    const start = new Date("2026-12-18T20:00:00-03:00");
    expect(generateWeeklyOccurrences(start)).toHaveLength(DEFAULT_REPEAT_WEEKLY_COUNT);
  });

  it("spaces every occurrence exactly 7 days after the previous one", () => {
    const start = new Date("2026-12-18T20:00:00-03:00");
    const occurrences = generateWeeklyOccurrences(start, 4);
    for (let i = 1; i < occurrences.length; i++) {
      const diffDays = (occurrences[i].getTime() - occurrences[i - 1].getTime()) / (24 * 60 * 60 * 1000);
      expect(diffDays).toBe(7);
    }
  });

  it("keeps the same wall-clock time on every occurrence", () => {
    const start = new Date("2026-12-18T20:00:00-03:00");
    const occurrences = generateWeeklyOccurrences(start, 8);
    for (const occurrence of occurrences) {
      expect(occurrence.getUTCHours()).toBe(start.getUTCHours());
      expect(occurrence.getUTCMinutes()).toBe(start.getUTCMinutes());
    }
  });

  it("the first occurrence is the start date itself", () => {
    const start = new Date("2026-12-18T20:00:00-03:00");
    const [first] = generateWeeklyOccurrences(start, 1);
    expect(first.getTime()).toBe(start.getTime());
  });

  it("clamps a count under 1 to a single occurrence", () => {
    const start = new Date("2026-12-18T20:00:00-03:00");
    expect(generateWeeklyOccurrences(start, 0)).toHaveLength(1);
    expect(generateWeeklyOccurrences(start, -3)).toHaveLength(1);
  });
});
