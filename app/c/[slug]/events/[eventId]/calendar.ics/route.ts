import { notFound } from "next/navigation";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { getEventDetail } from "@/lib/events/service";
import { buildIcsCalendar } from "@/lib/calendar/ics";
import { eventToCalendarInput } from "@/lib/calendar/service";

/**
 * Per-event ICS download (ticket 010) and the target of the "add to Apple
 * calendar" button (components/calendar/add-to-calendar.tsx) - Apple
 * Calendar has no template URL scheme, so that button just links here.
 * Goes through the normal session (requireCommunityMember, same guard the
 * event detail page uses) and getEventDetail(), which already applies
 * every visibility rule (address/online_url masked for a non-going
 * viewer) - this route never re-derives that.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; eventId: string }> }) {
  const { slug, eventId } = await params;
  const ctx = await requireCommunityMember(slug);
  const event = await getEventDetail(ctx.supabase, eventId);

  if (!event || event.communityId !== ctx.communityId) {
    notFound();
  }

  const ics = buildIcsCalendar(
    [
      eventToCalendarInput({
        id: event.id,
        title: event.title,
        description: event.description,
        locationType: event.locationType,
        address: event.address,
        startAt: event.startAt,
        endAt: event.endAt,
        status: event.status,
        onlineUrl: event.onlineUrl,
        icsSequence: event.icsSequence,
      }),
    ],
    { calendarName: event.title },
  );

  return new Response(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${event.id}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
