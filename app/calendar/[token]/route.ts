import { createClient } from "@/lib/supabase/server";
import { buildIcsCalendar, type CalendarEventInput } from "@/lib/calendar/ics";
import { locationLabelForCalendar } from "@/lib/calendar/service";
import { hashCalendarToken, stripIcsExtension } from "@/lib/calendar/tokens";

/**
 * The private per-member ICS feed (ticket 010): `/calendar/<token>.ics`.
 * [token] just captures whatever text follows "/calendar/" - including the
 * literal ".ics" - so that's stripped here, not matched by Next's router.
 * Authenticates by token only (no session, no cookies needed): hashes the
 * raw token and calls two security definer functions
 * (20261213070002_ticket010_calendar_feed.sql) that do their own lookup by
 * hash. A rotated or revoked token hashes to something no longer stored,
 * so this 404s immediately - no separate "disable" step needed.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token: routeParam } = await params;
  const token = stripIcsExtension(routeParam);
  if (!token) {
    return new Response("not found", { status: 404 });
  }

  const tokenHash = hashCalendarToken(token);
  const supabase = await createClient();

  const { data: isValid, error: validError } = await supabase.rpc("is_calendar_feed_token_valid", { p_token_hash: tokenHash });
  if (validError) {
    return new Response("error", { status: 500 });
  }
  if (!isValid) {
    return new Response("not found", { status: 404 });
  }

  const { data: rows, error } = await supabase.rpc("get_calendar_feed_events", { p_token_hash: tokenHash });
  if (error) {
    return new Response("error", { status: 500 });
  }

  type FeedRow = {
    event_id: string;
    title: string;
    description: string | null;
    location_type: "in_person" | "online" | "hybrid";
    address: string | null;
    online_url: string | null;
    start_at: string;
    end_at: string;
    status: "pending_approval" | "published" | "rejected" | "cancelled";
    ics_sequence: number;
  };

  const events: CalendarEventInput[] = ((rows ?? []) as FeedRow[]).map((row) => ({
    id: row.event_id,
    title: row.title,
    description: row.description,
    locationLabel: locationLabelForCalendar({ locationType: row.location_type, address: row.address }),
    onlineUrl: row.online_url,
    startAt: row.start_at,
    endAt: row.end_at,
    sequence: row.ics_sequence,
    cancelled: row.status === "cancelled",
  }));

  const ics = buildIcsCalendar(events, { calendarName: "tus planes en barrio", method: "PUBLISH" });

  return new Response(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="barrio.ics"',
      "Cache-Control": "no-store",
    },
  });
}
