import { describe, expect, it } from "vitest";
import { isQuietHour, shouldHoldForQuietHours } from "./quiet-hours";

// Mendoza is UTC-3 all year.
const at = (utcHour: number, minute = 0) => new Date(Date.UTC(2026, 11, 14, utcHour, minute));

describe("quiet hours (23:00-08:00 Mendoza)", () => {
  it("is quiet at 23:00 and at 07:59 local", () => {
    expect(isQuietHour(at(2))).toBe(true); // 23:00
    expect(isQuietHour(at(10, 59))).toBe(true); // 07:59
  });

  it("is not quiet at 08:00 or 22:59 local", () => {
    expect(isQuietHour(at(11))).toBe(false); // 08:00
    expect(isQuietHour(at(1, 59))).toBe(false); // 22:59
  });

  it("holds a reminder at night but never an event change or cancellation", () => {
    expect(shouldHoldForQuietHours("reminder_24h", at(5))).toBe(true);
    expect(shouldHoldForQuietHours("event_changed", at(5))).toBe(false);
    expect(shouldHoldForQuietHours("event_cancelled", at(5))).toBe(false);
  });

  it("never holds a safety help request, even at 03:00", () => {
    expect(shouldHoldForQuietHours("safety_help_request", at(6))).toBe(false);
  });

  it("sends everything during the day", () => {
    expect(shouldHoldForQuietHours("scout_invite", at(15))).toBe(false);
  });
});
