import { describe, expect, it } from "vitest";
import { DEFAULT_TIME_ZONE, formatClock, formatDay, parseZonedLocal, toZonedLocal } from "./zone";

describe("parseZonedLocal", () => {
  it("reads Mendoza wall-clock time as UTC-3, whatever the server zone is", () => {
    expect(parseZonedLocal("2026-12-22T19:00", DEFAULT_TIME_ZONE).toISOString()).toBe("2026-12-22T22:00:00.000Z");
  });

  it("crosses midnight correctly", () => {
    expect(parseZonedLocal("2026-12-22T23:30", DEFAULT_TIME_ZONE).toISOString()).toBe("2026-12-23T02:30:00.000Z");
  });

  it("follows daylight saving in zones that have it", () => {
    expect(parseZonedLocal("2026-07-01T12:00", "America/New_York").toISOString()).toBe("2026-07-01T16:00:00.000Z");
    expect(parseZonedLocal("2026-12-01T12:00", "America/New_York").toISOString()).toBe("2026-12-01T17:00:00.000Z");
  });

  it("returns an Invalid Date for junk, like new Date() does", () => {
    expect(Number.isNaN(parseZonedLocal("", DEFAULT_TIME_ZONE).getTime())).toBe(true);
    expect(Number.isNaN(parseZonedLocal("mañana", DEFAULT_TIME_ZONE).getTime())).toBe(true);
  });
});

describe("toZonedLocal", () => {
  it("round-trips with parseZonedLocal", () => {
    const iso = parseZonedLocal("2026-12-22T19:00", DEFAULT_TIME_ZONE).toISOString();
    expect(toZonedLocal(iso, DEFAULT_TIME_ZONE)).toBe("2026-12-22T19:00");
  });

  it("shows a UTC instant in Mendoza time", () => {
    expect(toZonedLocal("2026-12-22T22:00:00.000Z", DEFAULT_TIME_ZONE)).toBe("2026-12-22T19:00");
  });
});

describe("display helpers", () => {
  it("print the community's clock, not the server's", () => {
    expect(formatClock("2026-12-22T22:00:00.000Z", DEFAULT_TIME_ZONE)).toBe("19:00");
    expect(formatDay("2026-12-23T02:30:00.000Z", DEFAULT_TIME_ZONE, { day: "numeric", month: "long" })).toBe("22 de diciembre");
  });

  it("uses 24-hour time, never 'a. m.' / 'p. m.'", () => {
    expect(formatClock("2026-12-18T00:00:00.000Z", DEFAULT_TIME_ZONE)).toBe("21:00");
    expect(formatClock("2026-12-17T04:13:00.000Z", DEFAULT_TIME_ZONE)).toBe("01:13");
  });

  it("writes a card's day as 'jue 17'", () => {
    expect(formatDay("2026-12-18T00:00:00.000Z", DEFAULT_TIME_ZONE, { weekday: "short", day: "numeric" })).toBe("jue 17");
  });
});
