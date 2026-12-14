// P0G-13: the weekly digest's due-check. The cron route runs hourly
// (members are spread across time zones, so a single fixed UTC time would
// miss almost everyone's actual Monday morning) - this is what decides,
// for one already-resolved time zone (lib/digest/zone.ts), whether *this*
// run is the one that should send.
export const DIGEST_HOUR = 9;

// Intl's "short" weekday in en-US is always one of these three-letter
// abbreviations regardless of the zone, so this never depends on a locale
// guess the way parsing a long name back into a number would.
const MONDAY = "Mon";

/**
 * True for the member's entire local hour from 09:00 up to (not including)
 * 10:00 on a Monday, in `timeZone` - whatever `now` actually is in UTC. An
 * hourly cron landing anywhere in that hour catches it exactly once a week;
 * a DST transition that skips or repeats a clock hour in some zone still
 * only ever matches the wall-clock hour literally labelled 09:00, which
 * Intl.DateTimeFormat (not a fixed offset) accounts for.
 */
export function isDigestDueNow(now: Date, timeZone: string): boolean {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const weekday = parts.find((part) => part.type === "weekday")?.value;
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  return weekday === MONDAY && hour === DIGEST_HOUR;
}
