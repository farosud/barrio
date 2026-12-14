import type { createClient } from "@/lib/supabase/server";
import type { EventType, RsvpStatus } from "@/lib/policy";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** The caller's own RSVP for an event, or null if they haven't RSVP'd at all. */
export async function getMyRsvp(supabase: SupabaseServerClient, eventId: string, userId: string): Promise<RsvpStatus | null> {
  const { data, error } = await supabase
    .from("rsvps")
    .select("status")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.status as RsvpStatus | undefined) ?? null;
}

/** The caller's own RSVP status for several events at once (the feed's "voy" pills), keyed by event id. */
export async function getMyRsvpStatuses(
  supabase: SupabaseServerClient,
  eventIds: readonly string[],
  userId: string,
): Promise<Map<string, RsvpStatus>> {
  const statuses = new Map<string, RsvpStatus>();
  if (eventIds.length === 0) return statuses;
  const { data, error } = await supabase.from("rsvps").select("event_id, status").eq("user_id", userId).in("event_id", [...eventIds]);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) statuses.set(row.event_id as string, row.status as RsvpStatus);
  return statuses;
}

/**
 * Going counts for several events at once, keyed by event id. Reads
 * through get_event_going_counts() (security definer, aggregate only):
 * the rsvps SELECT policy only exposes a member's own row, so counting
 * rsvps directly showed "0 de N" to plain members. Events the caller
 * cannot see are absent from the map.
 */
export async function getGoingCounts(
  supabase: SupabaseServerClient,
  eventIds: readonly string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (eventIds.length === 0) return counts;
  const { data, error } = await supabase.rpc("get_event_going_counts", { p_event_ids: [...eventIds] });
  if (error) throw new Error(error.message);
  for (const row of (data ?? []) as { event_id: string; going_count: number }[]) {
    counts.set(row.event_id, row.going_count);
  }
  return counts;
}

/** How many members are currently "going" - the number shown as "X de N" on cards and detail. */
export async function getGoingCount(supabase: SupabaseServerClient, eventId: string): Promise<number> {
  const counts = await getGoingCounts(supabase, [eventId]);
  return counts.get(eventId) ?? 0;
}

export type SetRsvpResult = { status: RsvpStatus };

/** Calls supabase/migrations/20261213030001_ticket008_set_rsvp.sql's set_rsvp() - see that function for the capacity/waitlist rules. */
export async function setRsvp(supabase: SupabaseServerClient, eventId: string, status: RsvpStatus): Promise<SetRsvpResult> {
  const { data, error } = await supabase.rpc("set_rsvp", { p_event_id: eventId, p_status: status }).single();
  if (error) throw new Error(error.message);
  return { status: (data as { status: RsvpStatus }).status };
}

export type UpcomingRsvp = {
  eventId: string;
  communityId: string;
  status: RsvpStatus;
  waitlistPosition: number | null;
  event: { title: string; startAt: string; type: EventType };
};

/**
 * The caller's own upcoming RSVPs (ticket 011's list_my_rsvps tool, and
 * reusable by any future surface that wants the same thing) - "going",
 * "maybe" or "waitlist", for events that haven't started yet, optionally
 * scoped to one community. Two steps rather than one embedded select
 * (lib/feed/service.ts's listWeeklyFeed does the same) to keep the result
 * shape simple and avoid guessing PostgREST's embedded-filter syntax for a
 * query this infrequent.
 */
export async function listUpcomingRsvps(
  supabase: SupabaseServerClient,
  userId: string,
  communityId?: string,
): Promise<UpcomingRsvp[]> {
  const { data: rsvpRows, error: rsvpError } = await supabase
    .from("rsvps")
    .select("event_id, status, waitlist_position")
    .eq("user_id", userId)
    .in("status", ["going", "maybe", "waitlist"]);
  if (rsvpError) throw new Error(rsvpError.message);
  if (!rsvpRows || rsvpRows.length === 0) return [];

  const eventIds = rsvpRows.map((row) => row.event_id as string);
  const nowIso = new Date().toISOString();

  let eventsQuery = supabase
    .from("events")
    .select("id, community_id, title, start_at, type")
    .in("id", eventIds)
    .gte("start_at", nowIso);
  if (communityId) eventsQuery = eventsQuery.eq("community_id", communityId);

  const { data: eventRows, error: eventsError } = await eventsQuery.order("start_at", { ascending: true });
  if (eventsError) throw new Error(eventsError.message);
  if (!eventRows || eventRows.length === 0) return [];

  const rsvpByEventId = new Map(
    rsvpRows.map((row) => [row.event_id as string, { status: row.status as RsvpStatus, waitlistPosition: row.waitlist_position as number | null }]),
  );

  return eventRows.map((row) => {
    const rsvp = rsvpByEventId.get(row.id as string);
    return {
      eventId: row.id as string,
      communityId: row.community_id as string,
      status: rsvp?.status as RsvpStatus,
      waitlistPosition: rsvp?.waitlistPosition ?? null,
      event: { title: row.title as string, startAt: row.start_at as string, type: row.type as EventType },
    };
  });
}
