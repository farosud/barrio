// Barrio's communities schedule in their own time zone (communities.time_zone,
// America/Argentina/Mendoza for Faro). The server runs in UTC, so every place that
// reads a datetime-local value or prints an event time has to go through here:
// `new Date("2026-12-22T19:00")` and `toLocaleTimeString()` silently use the
// server's zone and shift every event by the community's UTC offset.

export const DEFAULT_TIME_ZONE = "America/Argentina/Mendoza";

const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

function offsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * Reads a datetime-local value ("2026-12-22T19:00") as wall-clock time in
 * `timeZone` and returns the instant. Invalid input returns an Invalid Date,
 * like `new Date("nope")`, so callers keep their existing NaN checks.
 */
export function parseZonedLocal(value: string, timeZone: string): Date {
  const match = LOCAL_INPUT.exec(value.trim());
  if (!match) return new Date(Number.NaN);
  const [, y, mo, d, h, mi, s] = match;
  const wallAsUtc = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s ?? 0));
  const first = wallAsUtc - offsetMs(wallAsUtc, timeZone);
  const second = wallAsUtc - offsetMs(first, timeZone);
  return new Date(second);
}

/** The inverse of parseZonedLocal: an instant as a datetime-local value in `timeZone`. */
export function toZonedLocal(iso: string | Date, timeZone: string): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** "mar, 15 de dic" style day text in the community's zone. */
export function formatDay(value: string | Date, timeZone: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("es-AR", { ...options, timeZone }).format(new Date(value));
}

/** "19:00" (24h, es-AR) in the community's zone. */
export function formatClock(value: string | Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(new Date(value));
}
