import { describe, expect, it } from "vitest";
import { isAggregateReady } from "./aggregate";

describe("isAggregateReady", () => {
  const event = { startAt: "2026-12-19T20:00:00Z", endAt: "2026-12-19T22:00:00Z" }; // ends 22:00, ready at 22:00 + 24h

  it("is not ready with fewer than 3 responses, even long after 24 hours", () => {
    expect(isAggregateReady({ responseCount: 2, event, now: new Date("2026-12-25T00:00:00Z") })).toBe(false);
  });

  it("is not ready with 3+ responses before 24 hours have passed", () => {
    expect(isAggregateReady({ responseCount: 5, event, now: new Date("2026-12-20T10:00:00Z") })).toBe(false);
  });

  it("is ready with exactly 3 responses once 24 hours have passed", () => {
    expect(isAggregateReady({ responseCount: 3, event, now: new Date("2026-12-20T22:00:00Z") })).toBe(true);
  });

  it("is ready with more than 3 responses after 24 hours", () => {
    expect(isAggregateReady({ responseCount: 10, event, now: new Date("2026-12-21T00:00:00Z") })).toBe(true);
  });
});
