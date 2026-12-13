// P0 gap (spec 3.21): "events render in the community time zone with the
// member's local time shown when different". The viewer's zone isn't stored
// anywhere; the browser knows it, so the hint is computed client-side
// (components/ui/local-time-hint.tsx) and nothing about it leaves the device.

function wallClock(value: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return get("year") + "-" + get("month") + "-" + get("day") + "T" + get("hour") + ":" + get("minute");
}

/** "tu hora: vie 18 dic, 19:00 (Madrid)" when the viewer's wall clock differs from the community's at that instant; null when it's the same. */
export function localTimeHint(startAt: string | Date, communityTimeZone: string, viewerTimeZone: string): string | null {
  const instant = new Date(startAt);
  if (Number.isNaN(instant.getTime())) return null;
  try {
    if (wallClock(instant, communityTimeZone) === wallClock(instant, viewerTimeZone)) return null;
    const day = new Intl.DateTimeFormat("es-AR", { weekday: "short", day: "numeric", month: "short", timeZone: viewerTimeZone }).format(instant);
    const clock = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: viewerTimeZone }).format(instant);
    const place = viewerTimeZone.split("/").pop()?.replace(/_/g, " ") ?? viewerTimeZone;
    return "tu hora: " + day + ", " + clock + " (" + place + ")";
  } catch {
    return null;
  }
}
