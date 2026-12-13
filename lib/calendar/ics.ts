// RFC 5545 (iCalendar) generation for ticket 010: per-event download, "add
// to Google/Apple calendar", and the private per-member feed
// (app/calendar/[token]/route.ts). Every time is emitted in UTC ("Z"
// suffix) rather than a VTIMEZONE block - a plain UTC DTSTART/DTEND is
// just as correct for any calendar app and sidesteps maintaining a
// VTIMEZONE purely for Faro's fixed, DST-free offset (see ticket 006's
// same call on "repeat weekly").

const CRLF = "\r\n";

/** Escapes text per RFC 5545 section 3.3.11 - backslash, semicolon, comma, then newlines. Order matters: backslash first. */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/**
 * Folds a content line at 75 octets (RFC 5545 section 3.1): every
 * continuation starts with CRLF + a single space, which itself counts
 * toward the next line's 75-octet budget. Splits on UTF-8 byte boundaries,
 * never inside a multi-byte character.
 */
export function foldIcsLine(line: string): string {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;

  const chunks: string[] = [];
  let start = 0;
  let limit = 75;
  while (start < bytes.length) {
    let end = Math.min(start + limit, bytes.length);
    while (end > start && (bytes[end] & 0xc0) === 0x80) end--;
    chunks.push(bytes.subarray(start, end).toString("utf8"));
    start = end;
    limit = 74; // the continuation's leading space counts toward its own 75 octets
  }
  return chunks.join(CRLF + " ");
}

/** YYYYMMDDTHHMMSSZ - the UTC form every DTSTART/DTEND/DTSTAMP in this module uses. */
export function formatIcsDateTimeUtc(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

/** Stable across regenerations and reschedules - the same event always gets the same UID so a calendar app updates it in place instead of duplicating it. */
export function icsEventUid(eventId: string): string {
  return `event-${eventId}@barrio.local`;
}

export type CalendarEventInput = {
  id: string;
  title: string;
  description?: string | null;
  /** Already resolved by the caller to whatever the viewer is allowed to see - "online" for an online event, the address, or null. Never resolved inside this module. */
  locationLabel?: string | null;
  onlineUrl?: string | null;
  startAt: string;
  endAt: string;
  sequence?: number;
  cancelled?: boolean;
  /** Fixed "now" for DTSTAMP in tests; defaults to the real clock. */
  now?: string;
};

function buildVEvent(event: CalendarEventInput): string[] {
  const lines = [
    "BEGIN:VEVENT",
    `UID:${icsEventUid(event.id)}`,
    `DTSTAMP:${formatIcsDateTimeUtc(event.now ?? new Date().toISOString())}`,
    `DTSTART:${formatIcsDateTimeUtc(event.startAt)}`,
    `DTEND:${formatIcsDateTimeUtc(event.endAt)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `SEQUENCE:${event.sequence ?? 0}`,
    `STATUS:${event.cancelled ? "CANCELLED" : "CONFIRMED"}`,
  ];
  if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  if (event.locationLabel) lines.push(`LOCATION:${escapeIcsText(event.locationLabel)}`);
  if (event.onlineUrl) lines.push(`URL:${escapeIcsText(event.onlineUrl)}`);
  lines.push("END:VEVENT");
  return lines;
}

export type BuildIcsCalendarOptions = {
  calendarName?: string;
  /** Defaults to CANCEL when the (single) event is cancelled, PUBLISH otherwise - see the per-event download route. The multi-event member feed always passes PUBLISH explicitly and relies on each VEVENT's own STATUS instead (a feed subscription isn't a one-off cancellation notice). */
  method?: "PUBLISH" | "CANCEL";
};

/** One VCALENDAR containing every given VEVENT, CRLF-terminated and folded - ready to write as the response body of an .ics download or feed. */
export function buildIcsCalendar(events: CalendarEventInput[], options: BuildIcsCalendarOptions = {}): string {
  const method = options.method ?? (events.length === 1 && events[0]?.cancelled ? "CANCEL" : "PUBLISH");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//barrio//reminders-ics//ES", "CALSCALE:GREGORIAN", `METHOD:${method}`];
  if (options.calendarName) lines.push(`X-WR-CALNAME:${escapeIcsText(options.calendarName)}`);
  for (const event of events) lines.push(...buildVEvent(event));
  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join(CRLF) + CRLF;
}
