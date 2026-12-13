export const DEFAULT_REPEAT_WEEKLY_COUNT = 8;

/**
 * "Repeat weekly" (ticket 006): `count` occurrences starting at `startAt`,
 * each exactly 7 days after the previous one. Adding whole days in UTC
 * keeps the same wall-clock time in the community's time zone - correct
 * for Faro's `America/Argentina/Mendoza`, which has not observed DST since
 * 2009, and for any other zone without a DST transition in the 8-week
 * window. A DST-aware per-zone calendar is P1 (full recurring series).
 */
export function generateWeeklyOccurrences(startAt: Date, count: number = DEFAULT_REPEAT_WEEKLY_COUNT): Date[] {
  const occurrenceCount = Math.max(1, Math.trunc(count));
  return Array.from(
    { length: occurrenceCount },
    (_, i) => new Date(startAt.getTime() + i * 7 * 24 * 60 * 60 * 1000),
  );
}
