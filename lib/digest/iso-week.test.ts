import { describe, expect, it } from "vitest";
import { digestDedupeKey, getIsoWeek } from "./iso-week";

const UTC_NOON = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day, 12, 0));

describe("getIsoWeek", () => {
  it("4 January is always in week 1 of its own year - the defining property of ISO 8601 week numbering", () => {
    for (const year of [2023, 2024, 2025, 2026, 2027]) {
      expect(getIsoWeek(UTC_NOON(year, 1, 4), "UTC")).toEqual({ isoYear: year, isoWeek: 1 });
    }
  });

  it("consecutive Mondays increase the week number by exactly one", () => {
    const first = getIsoWeek(UTC_NOON(2026, 3, 2), "UTC"); // a Monday
    const second = getIsoWeek(UTC_NOON(2026, 3, 9), "UTC"); // the next Monday
    expect(second.isoYear).toBe(first.isoYear);
    expect(second.isoWeek).toBe(first.isoWeek + 1);
  });

  it("the last days of December can belong to week 1 of the next ISO year", () => {
    // 2025-12-29 is a Monday; its Thursday (2026-01-01) is in 2026, so the
    // whole week - including this Monday, still in December - is ISO week 1
    // of 2026, not week 53 of 2025.
    expect(getIsoWeek(UTC_NOON(2025, 12, 29), "UTC")).toEqual({ isoYear: 2026, isoWeek: 1 });
  });

  it("the first days of January can belong to the last ISO week of the previous year", () => {
    // 2027-01-01 is a Friday; its week's Thursday (2026-12-31) is in 2026,
    // so this January day is still part of 2026's last ISO week.
    const { isoYear, isoWeek } = getIsoWeek(UTC_NOON(2027, 1, 1), "UTC");
    expect(isoYear).toBe(2026);
    expect(isoWeek).toBeGreaterThanOrEqual(52);
  });

  it("reads the calendar date in the given time zone, not UTC", () => {
    // 01:00 UTC on a Monday is still Sunday night in Mendoza (UTC-3) -
    // the previous ISO week.
    const monday = UTC_NOON(2026, 3, 2);
    monday.setUTCHours(1, 0, 0, 0);
    const sundayStillInMendoza = getIsoWeek(monday, "America/Argentina/Mendoza");
    const mondayInUtc = getIsoWeek(monday, "UTC");
    expect(sundayStillInMendoza.isoWeek).toBe(mondayInUtc.isoWeek - 1);
  });
});

describe("digestDedupeKey", () => {
  it("pads the week to two digits and includes the member and year", () => {
    expect(digestDedupeKey("user-1", 2026, 3)).toBe("weekly_digest:user-1:2026-03");
    expect(digestDedupeKey("user-1", 2026, 51)).toBe("weekly_digest:user-1:2026-51");
  });

  it("two different members never collide", () => {
    expect(digestDedupeKey("user-1", 2026, 51)).not.toBe(digestDedupeKey("user-2", 2026, 51));
  });

  it("two different weeks for the same member never collide", () => {
    expect(digestDedupeKey("user-1", 2026, 51)).not.toBe(digestDedupeKey("user-1", 2026, 52));
  });
});
