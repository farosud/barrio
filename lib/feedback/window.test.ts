import { describe, expect, it } from "vitest";
import { effectiveEndAt, isFeedbackWindowOpen } from "./window";

describe("effectiveEndAt", () => {
  it("uses end_at when the host set one", () => {
    const end = effectiveEndAt({ startAt: "2026-12-19T20:00:00Z", endAt: "2026-12-19T22:30:00Z" });
    expect(end.toISOString()).toBe("2026-12-19T22:30:00.000Z");
  });

  it("falls back to a 3-hour default duration when there's no end_at", () => {
    const end = effectiveEndAt({ startAt: "2026-12-19T20:00:00Z", endAt: null });
    expect(end.toISOString()).toBe("2026-12-19T23:00:00.000Z");
  });
});

describe("isFeedbackWindowOpen", () => {
  const event = { startAt: "2026-12-19T20:00:00Z", endAt: "2026-12-19T22:00:00Z" };

  it("is closed before the plan ends", () => {
    expect(isFeedbackWindowOpen(event, new Date("2026-12-19T21:00:00Z"))).toBe(false);
  });

  it("opens the instant the plan ends", () => {
    expect(isFeedbackWindowOpen(event, new Date("2026-12-19T22:00:00Z"))).toBe(true);
  });

  it("is still open partway through the 48-hour window", () => {
    expect(isFeedbackWindowOpen(event, new Date("2026-12-20T22:00:00Z"))).toBe(true);
  });

  it("closes right at the 48-hour mark", () => {
    expect(isFeedbackWindowOpen(event, new Date("2026-12-21T22:00:00Z"))).toBe(true);
    expect(isFeedbackWindowOpen(event, new Date("2026-12-21T22:00:01Z"))).toBe(false);
  });
});
