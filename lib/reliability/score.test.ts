import { describe, expect, it } from "vitest";
import { computeReliability, outcomesInWindow, type AttendanceOutcome } from "./score";

const NOW = new Date("2026-12-13T12:00:00Z");

function outcome(daysAgo: number, kind: AttendanceOutcome["outcome"], id = String(daysAgo) + kind): AttendanceOutcome {
  return { eventId: id, endedAt: new Date(NOW.getTime() - daysAgo * 24 * 60 * 60 * 1000).toISOString(), outcome: kind };
}

describe("computeReliability", () => {
  it("is hidden until there are 3 counted plans", () => {
    expect(computeReliability([], NOW)).toEqual({ visible: false, counted: 0, needed: 3 });
    expect(computeReliability([outcome(1, "no_show"), outcome(2, "attended")], NOW)).toEqual({ visible: false, counted: 2, needed: 3 });
  });

  it("shows attended over counted once there are enough plans", () => {
    const summary = computeReliability([outcome(1, "attended"), outcome(2, "attended"), outcome(3, "attended")], NOW);
    expect(summary).toEqual({ visible: true, counted: 3, attended: 3, noShows: 0, percent: 100 });
  });

  it("a no-show lowers it and attendance raises it", () => {
    const base = [outcome(1, "attended"), outcome(2, "attended"), outcome(3, "attended"), outcome(4, "no_show")];
    const withMiss = computeReliability(base, NOW);
    expect(withMiss).toMatchObject({ visible: true, counted: 4, attended: 3, noShows: 1, percent: 75 });

    const withMoreAttendance = computeReliability([...base, outcome(5, "attended"), outcome(6, "attended")], NOW);
    expect(withMoreAttendance).toMatchObject({ visible: true, attended: 5, noShows: 1, percent: 83 });

    const withAnotherMiss = computeReliability([...base, outcome(5, "no_show")], NOW);
    expect(withAnotherMiss).toMatchObject({ visible: true, attended: 3, noShows: 2, percent: 60 });
  });

  it("only counts the last 60 days: a no-show decays out of the window", () => {
    const outcomes = [outcome(10, "attended"), outcome(20, "attended"), outcome(30, "attended"), outcome(59, "no_show"), outcome(61, "no_show"), outcome(90, "no_show")];
    expect(computeReliability(outcomes, NOW)).toMatchObject({ visible: true, counted: 4, noShows: 1, percent: 75 });

    // Same data seen 3 days later: the 59-day-old no-show is now 62 days old and gone.
    const later = new Date(NOW.getTime() + 3 * 24 * 60 * 60 * 1000);
    expect(computeReliability(outcomes, later)).toMatchObject({ visible: true, counted: 3, noShows: 0, percent: 100 });
  });

  it("keeps the 60-day edge inclusive and ignores plans that have not ended yet", () => {
    expect(outcomesInWindow([outcome(60, "attended", "edge")], NOW).map((o) => o.eventId)).toEqual(["edge"]);
    expect(outcomesInWindow([outcome(-1, "attended", "future")], NOW)).toEqual([]);
  });

  it("rounds the percentage", () => {
    const outcomes = [outcome(1, "attended"), outcome(2, "attended"), outcome(3, "no_show")];
    expect(computeReliability(outcomes, NOW)).toMatchObject({ percent: 67 });
  });
});
