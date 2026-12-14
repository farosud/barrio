import type { createClient } from "@/lib/supabase/server";
import type { EventType, LocationType } from "@/lib/policy";
import { pickReason, scoreEvent } from "./ranking";
import { getGoingCounts } from "@/lib/rsvp/service";
import type { FeedEvent, MemberSignals, ScoredFeedEvent } from "./types";
import { getFeedHides, isHidden } from "./hides";
import { getLessTypes } from "./less";
import { applyTypeDiversity } from "./diversity";
import { matchesFormatFilter, type FormatFilter } from "./filters";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;


export type { FormatFilter };

/** YYYY-MM-DD for `date` in `timeZone` - used both for the day-strip filter and to build its 7 day keys. */
export function localDateKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** Exported for the event detail page's "por qué te recomendamos" explanation of a single event. */
export async function getMemberSignals(supabase: SupabaseServerClient, userId: string): Promise<MemberSignals> {
  const [{ data: profileRow }, { data: privateRow }, { data: pastRsvpRows }, lessTypes] = await Promise.all([
    supabase.from("profiles").select("interests").eq("user_id", userId).maybeSingle(),
    supabase.from("profile_private").select("zones, availability, preferences").eq("user_id", userId).maybeSingle(),
    // The types of the plans they already went to come with the RSVPs, in the same request.
    supabase.from("rsvps").select("events(type)").eq("user_id", userId).eq("status", "going"),
    getLessTypes(supabase, userId),
  ]);

  const pastGoingTypes = new Set<EventType>();
  for (const row of (pastRsvpRows ?? []) as { events: { type: string } | { type: string }[] | null }[]) {
    const event = Array.isArray(row.events) ? row.events[0] : row.events;
    if (event) pastGoingTypes.add(event.type as EventType);
  }

  const preferences = (privateRow?.preferences as { modality?: MemberSignals["modality"] } | null) ?? null;

  return {
    interests: (profileRow?.interests as string[] | null) ?? [],
    zones: (privateRow?.zones as string[] | null) ?? [],
    availability: (privateRow?.availability as Record<string, boolean> | null) ?? {},
    modality: preferences?.modality ?? null,
    pastGoingTypes,
    lessTypes,
  };
}

/**
 * "Esta semana en faro" (ticket 008): published events in the member's
 * community for the next 7 days, ranked with a reason line each - never a
 * score or percentage (the per-event `score` field exists only to sort
 * and is not meant to reach a template). RLS on `events` already hides
 * events hosted by someone the caller blocked or who blocked them
 * (ticket 002's has_block_between), so this never has to filter that
 * itself. A member with no onboarding signals at all still gets a full
 * list, ranked by `pickReason`'s popularity fallback (ticket 008
 * acceptance: "a member who skipped onboarding still gets a feed from
 * popularity").
 */
export async function listWeeklyFeed(
  supabase: SupabaseServerClient,
  communityId: string,
  userId: string,
  timeZone: string,
  options: { format?: FormatFilter; dayKey?: string } = {},
): Promise<ScoredFeedEvent[]> {
  return applyTypeDiversity(await listWeeklyFeedRanked(supabase, communityId, userId, timeZone, options));
}

/**
 * Same as listWeeklyFeed, but in plain ranked order, before the type-diversity
 * reorder. The feed page loads the whole week this way and lets the browser
 * apply the format and day filters (lib/feed/filters.ts selectFormat), so
 * switching chips needs no server round trip and keeps the same order.
 */
export async function listWeeklyFeedRanked(
  supabase: SupabaseServerClient,
  communityId: string,
  userId: string,
  timeZone: string,
  options: { format?: FormatFilter; dayKey?: string } = {},
): Promise<ScoredFeedEvent[]> {
  const format = options.format ?? "todos";
  const now = new Date();
  const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  // The three reads do not depend on each other, so they go out together (they used to run one after the other).
  const [{ data: eventRows, error: eventsError }, hides, memberSignals] = await Promise.all([
    supabase
      .from("events")
      .select("id, type, title, start_at, max_people, location_type, zone, host_id, tags")
      .eq("community_id", communityId)
      .eq("status", "published")
      .gte("start_at", now.toISOString())
      .lte("start_at", weekFromNow.toISOString())
      .order("start_at", { ascending: true }),
    getFeedHides(supabase, userId),
    getMemberSignals(supabase, userId),
  ]);
  if (eventsError) throw new Error(eventsError.message);
  if (!eventRows || eventRows.length === 0) return [];

  const filteredRows = eventRows.filter((row) => {
    if (isHidden(hides, { id: row.id as string, hostId: row.host_id as string })) return false;
    if (!matchesFormatFilter(row.location_type as LocationType, format)) return false;
    if (options.dayKey && localDateKey(new Date(row.start_at as string), timeZone) !== options.dayKey) return false;
    return true;
  });
  if (filteredRows.length === 0) return [];

  const eventIds = filteredRows.map((row) => row.id as string);
  const hostIds = [...new Set(filteredRows.map((row) => row.host_id as string))];

  const [goingCountByEvent, { data: profileRows }] = await Promise.all([
    getGoingCounts(supabase, eventIds),
    supabase.from("profiles").select("user_id, display_name").in("user_id", hostIds),
  ]);
  const nameByHostId = new Map((profileRows ?? []).map((p) => [p.user_id as string, p.display_name as string | null]));

  const feedEvents: FeedEvent[] = filteredRows.map((row) => ({
    id: row.id as string,
    type: row.type as EventType,
    title: row.title as string,
    startAt: row.start_at as string,
    maxPeople: row.max_people as number,
    locationType: row.location_type as LocationType,
    zone: row.zone as string | null,
    hostId: row.host_id as string,
    hostDisplayName: nameByHostId.get(row.host_id as string) ?? null,
    goingCount: goingCountByEvent.get(row.id as string) ?? 0,
    tags: (row.tags as string[] | null) ?? [],
  }));

  const scored: ScoredFeedEvent[] = feedEvents.map((event) => {
    const { score, breakdown } = scoreEvent(event, memberSignals, timeZone);
    return { ...event, score, reason: pickReason(event, breakdown) };
  });

  scored.sort((a, b) => b.score - a.score || new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  return scored;
}
