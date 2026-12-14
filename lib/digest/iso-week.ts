// P0G-13: the weekly digest's dedupe key is per (member, ISO year, ISO
// week) - this is the only place that number gets computed, from the
// member's own local calendar date (lib/digest/zone.ts's resolved zone),
// not UTC or the server's zone.
export type IsoWeek = { isoYear: number; isoWeek: number };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The ISO 8601 week number and week-year for `now`'s calendar date as read
 * in `timeZone` - the standard "nearest Thursday" rule: a week belongs to
 * whichever year owns its Thursday, and 4 January is always in week 1 of
 * its year (used below as the fixed point, not asserted by the tests - the
 * tests check that property holds, among others).
 */
export function getIsoWeek(now: Date, timeZone: string): IsoWeek {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const date = new Date(Date.UTC(get("year"), get("month") - 1, get("day")));

  // Move to this ISO week's Thursday (ISO weeks run Monday-Sunday).
  const isoDayNumber = (date.getUTCDay() + 6) % 7; // Mon=0 ... Sun=6
  date.setUTCDate(date.getUTCDate() - isoDayNumber + 3);

  const isoYear = date.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(isoYear, 0, 4));
  const firstThursdayDayNumber = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstThursdayDayNumber + 3);

  const isoWeek = 1 + Math.round((date.getTime() - firstThursday.getTime()) / (7 * DAY_MS));
  return { isoYear, isoWeek };
}

/** The dedupe key the digest job writes to `notifications.dedupe_key` - see supabase/tests/digest_test.sql. */
export function digestDedupeKey(userId: string, isoYear: number, isoWeek: number): string {
  return `weekly_digest:${userId}:${isoYear}-${String(isoWeek).padStart(2, "0")}`;
}
