import { describe, expect, it } from "vitest";
import { isDigestDueNow } from "./due";

// Same two-pass refine lib/time/zone.ts's parseZonedLocal uses: Intl only
// ever converts an instant -> wall clock, never the other way, and the
// offset right at the target wall-clock time is what matters (not the
// offset at the first guess), which is exactly what a DST transition can
// get wrong if you don't refine.
function offsetMinutesAt(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instantMs));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return (asUtc - instantMs) / 60000;
}

/** The UTC instant for `hour`:`minute` local wall-clock on (year, month, day) in `timeZone`, whatever offset (standard or DST) is actually active then. */
function localInstant(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const refined = guess - offsetMinutesAt(guess, timeZone) * 60000;
  const settled = guess - offsetMinutesAt(refined, timeZone) * 60000;
  return new Date(settled);
}

/** The first local Monday in `timeZone` on or after (year, month, 1). */
function findLocalMonday(year: number, month: number, timeZone: string): number {
  for (let day = 1; day <= 28; day++) {
    const noon = localInstant(year, month, day, 12, 0, timeZone);
    if (new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(noon) === "Mon") return day;
  }
  throw new Error(`no Monday found in ${year}-${month} (${timeZone})`);
}

// America/Argentina/Mendoza never observes DST; America/New_York and
// Europe/Madrid do (opposite hemispheres, opposite seasons); Pacific/Auckland
// is far enough ahead of UTC (+12/+13) that its local Monday often falls on
// a different UTC calendar day than its local date - a good check that the
// weekday comparison is read from the zone, not from UTC.
const ZONES = ["America/Argentina/Mendoza", "America/New_York", "Europe/Madrid", "Pacific/Auckland"];
// One month on each side of the year - for a DST-observing zone these land
// in opposite halves of its DST calendar, so together they exercise both
// the standard and the daylight-saving offset without hardcoding either.
const MONTHS = [1, 7];

describe("isDigestDueNow", () => {
  for (const timeZone of ZONES) {
    for (const month of MONTHS) {
      describe(`${timeZone}, month ${month}`, () => {
        const monday = findLocalMonday(2025, month, timeZone);

        it("is due for the whole 09:00-09:59 local hour on Monday", () => {
          expect(isDigestDueNow(localInstant(2025, month, monday, 9, 0, timeZone), timeZone)).toBe(true);
          expect(isDigestDueNow(localInstant(2025, month, monday, 9, 30, timeZone), timeZone)).toBe(true);
          expect(isDigestDueNow(localInstant(2025, month, monday, 9, 59, timeZone), timeZone)).toBe(true);
        });

        it("is not due just before or just after that hour", () => {
          expect(isDigestDueNow(localInstant(2025, month, monday, 8, 59, timeZone), timeZone)).toBe(false);
          expect(isDigestDueNow(localInstant(2025, month, monday, 10, 0, timeZone), timeZone)).toBe(false);
        });

        it("is not due at 09:00 on the Sunday before or the Tuesday after", () => {
          expect(isDigestDueNow(localInstant(2025, month, monday - 1, 9, 0, timeZone), timeZone)).toBe(false);
          expect(isDigestDueNow(localInstant(2025, month, monday + 1, 9, 0, timeZone), timeZone)).toBe(false);
        });
      });
    }
  }

  it("the same instant is due in one zone and not another, when their local hours differ", () => {
    // A fixed instant: 09:00 Monday in Mendoza (UTC-3) is already past 09:00
    // in Madrid (UTC+1/+2) that same Monday, and not yet 09:00 the day
    // before in Auckland's case - zones disagree, and the function must
    // follow each zone's own clock, not a shared one.
    const mendozaMonday9am = localInstant(2025, 6, findLocalMonday(2025, 6, "America/Argentina/Mendoza"), 9, 0, "America/Argentina/Mendoza");
    expect(isDigestDueNow(mendozaMonday9am, "America/Argentina/Mendoza")).toBe(true);
    expect(isDigestDueNow(mendozaMonday9am, "Europe/Madrid")).toBe(false);
  });
});
