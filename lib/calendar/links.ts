// "Add to Google calendar" (a plain template URL, no API/account needed)
// and "add to Apple calendar" (just the .ics download - Apple Calendar
// opens an .ics link directly, no separate template format exists).
import { formatIcsDateTimeUtc } from "./ics";

export type GoogleCalendarLinkInput = {
  title: string;
  description?: string | null;
  locationLabel?: string | null;
  startAt: string;
  endAt: string;
};

/** https://calendar.google.com/calendar/render?action=TEMPLATE... - no Google account or API call on barrio's side. */
export function googleCalendarUrl(event: GoogleCalendarLinkInput): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${formatIcsDateTimeUtc(event.startAt)}/${formatIcsDateTimeUtc(event.endAt)}`,
  });
  if (event.description) params.set("details", event.description);
  if (event.locationLabel) params.set("location", event.locationLabel);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Apple Calendar has no template URL scheme - the .ics download itself is "add to Apple calendar". Kept as a named helper so call sites read the same way as googleCalendarUrl. */
export function appleCalendarUrl(icsDownloadUrl: string): string {
  return icsDownloadUrl;
}
