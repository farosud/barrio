import { describe, expect, it } from "vitest";
import { checkinWindowClosesAt, checkinWindowOpensAt, checkinWindowState, isCheckinWindowOpen } from "./window";

describe("checkinWindowOpensAt / checkinWindowClosesAt", () => {
  it("opens 2 hours before start and closes 3 hours after an explicit end_at", () => {
    const event = { startAt: "2026-12-19T20:00:00Z", endAt: "2026-12-19T22:00:00Z" };
    expect(checkinWindowOpensAt(event).toISOString()).toBe("2026-12-19T18:00:00.000Z");
    expect(checkinWindowClosesAt(event).toISOString()).toBe("2026-12-20T01:00:00.000Z");
  });

  it("defaults the end to start + 3h (ticket 009's default) when end_at is null", () => {
    const event = { startAt: "2026-12-19T20:00:00Z", endAt: null };
    // effective end = 23:00, +3h close = 02:00 next day.
    expect(checkinWindowClosesAt(event).toISOString()).toBe("2026-12-20T02:00:00.000Z");
  });
});

describe("checkinWindowState / isCheckinWindowOpen", () => {
  const event = { startAt: "2026-12-19T20:00:00Z", endAt: "2026-12-19T22:00:00Z" };
  // window: [18:00, 01:00 next day]

  it("is not open yet before the opening edge", () => {
    expect(checkinWindowState(event, new Date("2026-12-19T17:59:59Z"))).toBe("not_open_yet");
    expect(isCheckinWindowOpen(event, new Date("2026-12-19T17:59:59Z"))).toBe(false);
  });

  it("is open exactly at the opening edge (inclusive)", () => {
    expect(checkinWindowState(event, new Date("2026-12-19T18:00:00Z"))).toBe("open");
    expect(isCheckinWindowOpen(event, new Date("2026-12-19T18:00:00Z"))).toBe(true);
  });

  it("stays open through the event itself", () => {
    expect(checkinWindowState(event, new Date("2026-12-19T21:00:00Z"))).toBe("open");
  });

  it("is open exactly at the closing edge (inclusive)", () => {
    expect(checkinWindowState(event, new Date("2026-12-20T01:00:00Z"))).toBe("open");
    expect(isCheckinWindowOpen(event, new Date("2026-12-20T01:00:00Z"))).toBe(true);
  });

  it("is closed the instant after the closing edge", () => {
    expect(checkinWindowState(event, new Date("2026-12-20T01:00:01Z"))).toBe("closed");
    expect(isCheckinWindowOpen(event, new Date("2026-12-20T01:00:01Z"))).toBe(false);
  });
});
