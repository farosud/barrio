import { describe, expect, it } from "vitest";
import { feedbackNotReadyMessage, isAggregateReady, sortedTagCounts } from "./aggregate";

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

describe("feedbackNotReadyMessage", () => {
  const event = { startAt: "2026-12-19T20:00:00Z", endAt: "2026-12-19T22:00:00Z" };
  const zone = "America/Argentina/Mendoza";

  it("states the real threshold and when the 24 hours are up while it is still too early", () => {
    const message = feedbackNotReadyMessage(event, zone, new Date("2026-12-19T23:00:00Z"));
    expect(message).toContain("al menos 3 respuestas");
    expect(message).toContain("no antes del");
    // 22:00Z is 19:00 in Mendoza (UTC-3), so the results unlock a day later at 19:00.
    expect(message).toContain("19:00");
  });

  it("only states the threshold once the 24 hours have passed", () => {
    const message = feedbackNotReadyMessage(event, zone, new Date("2026-12-25T00:00:00Z"));
    expect(message).toBe("todavía no hay suficientes respuestas: se muestran con al menos 3 respuestas.");
  });

  it("never says how many responses there are so far", () => {
    expect(feedbackNotReadyMessage(event, zone, new Date("2026-12-25T00:00:00Z"))).not.toMatch(/faltan|\d+ de \d+/);
  });
});

describe("sortedTagCounts", () => {
  it("puts the most picked tag first and breaks ties alphabetically", () => {
    expect(sortedTagCounts({ "el lugar": 1, "buena gente": 4, "buena charla": 1, "muy largo": 2 })).toEqual([
      ["buena gente", 4],
      ["muy largo", 2],
      ["buena charla", 1],
      ["el lugar", 1],
    ]);
  });

  it("is empty for no tags", () => {
    expect(sortedTagCounts({})).toEqual([]);
  });
});
