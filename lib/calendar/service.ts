// Turns an already-RLS-and-visibility-resolved event (lib/events/service.ts's
// getEventDetail, which already masks address/online_url per
// lib/policy/visibility.ts) into the shape lib/calendar/ics.ts and
// lib/calendar/links.ts need - never re-derives visibility here.
import { effectiveEndAt } from "@/lib/feedback/window";
import type { CalendarEventInput } from "./ics";

export type EventForCalendar = {
  id: string;
  title: string;
  description: string | null;
  locationType: "in_person" | "online" | "hybrid";
  address: string | null;
  startAt: string;
  endAt: string | null;
  status: "pending_approval" | "published" | "rejected" | "cancelled";
  onlineUrl: string | null;
  icsSequence?: number;
};

/** "online" for an online event, the (already visibility-masked) address otherwise - never re-checks who may see it. */
export function locationLabelForCalendar(event: Pick<EventForCalendar, "locationType" | "address">): string | null {
  if (event.locationType === "online") return "online";
  return event.address;
}

export function eventToCalendarInput(event: EventForCalendar): CalendarEventInput {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    locationLabel: locationLabelForCalendar(event),
    onlineUrl: event.onlineUrl,
    startAt: event.startAt,
    endAt: (event.endAt ?? effectiveEndAt({ startAt: event.startAt, endAt: event.endAt }).toISOString()),
    sequence: event.icsSequence ?? 0,
    cancelled: event.status === "cancelled",
  };
}
