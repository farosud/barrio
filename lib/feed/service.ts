import type { createClient } from "@/lib/supabase/server";
import type { EventType, LocationType } from "@/lib/policy";
import { applyTypeDiversity } from "./diversity";
import { pickReason, scoreEvent } from "./ranking";
import { getGoingCounts } from "@/lib/rsvp/service";
import type { FeedEvent, MemberSignals, ScoredFeedEvent } from "./types";
import { getFeedHides, isHidden } from "./hides";
import { getLessTypes } from "./less";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type FormatFilter = "todos" | "presencial" | "online";

/** "Online" shows online and hybrid; "presencial" shows in-person and hybrid; "todos" shows everything (ticket 008). */
function matchesFormatFilter(locationType: LocationType, filter: FormatFilter): boolean {
  if (filter === "todos") return true;
  if (filter === "online") return locationType === "online" || locationType === "hybrid";
  return locationType === "in_person" || locationType === "hybrid";
}

/** YYYY-MM-DD for `date` in `timeZone` - used both for the day-strip filter and to build its 7 day keys. */
export function localDateKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** Exported for the event detail page's "por qué te recomendamos" explanation of a single event. */
export async function getMemberSignals(supabase: SupabaseServerClient, userId: string): Promise<MemberSignals> {
  const [{ data: profileRow }, { data: privateRow }, { data: pastRsvpRows }, lessTypes] = await Promise.all([
    supabase.from("profiles").select("interests").eq("user_id", userId).maybeSingle(),
    supabase.from("profile_private").select("zones, availability, preferences").eq("user_id", userId).maybeSingle(),
    supabase.from("rsvps").select("event_id").eq("user_id", userId).eq("status", "going"),
    getLessTypes(supabase, userId),
  ]);

  const pastEventIds = (pastRsvpRows ?? []).map((row) => row.event_id as string);
  let pastGoingTypes = new Set<EventType>();
  if (pastEventIds.length > 0) {
    const { data: pastEvents } = await supabase.from("events").select("type").in("id", pastEventIds);
    pastGoingTypes = new Set((pastEvents ?? []).map((row) => row.type as EventType));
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
  const format = options.format ?? "todos";
  const now = new Date();
  const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const { data: eventRows, error: eventsError } = await supabase
    .from("events")
    .select("id, type, title, start_at, max_people, location_type, zone, host_id, tags")
    .eq("community_id", communityId)
    .eq("status", "published")
    .gte("start_at", now.toISOString())
    .lte("start_at", weekFromNow.toISOString())
    .order("start_at", { ascending: true });
  if (eventsError) throw new Error(eventsError.message);
  if (!eventRows || eventRows.length === 0) return [];

  const hides = await getFeedHides(supabase, userId);
  const filteredRows = eventRows.filter((row) => {
    if (isHidden(hides, { id: row.id as string, hostId: row.host_id as string })) return false;
    if (!matchesFormatFilter(row.location_type as LocationType, format)) return false;
    if (options.dayKey && localDateKey(new Date(row.start_at as string), timeZone) !== options.dayKey) return false;
    return true;
  });
  if (filteredRows.length === 0) return [];

  const eventIds = filteredRows.map((row) => row.id as string);
  const hostIds = [...new Set(filteredRows.map((row) => row.host_id as string))];

  const [goingCountByEvent, { data: profileRows }, memberSignals] = await Promise.all([
    getGoingCounts(supabase, eventIds),
    supabase.from("profiles").select("user_id, display_name").in("user_id", hostIds),
    getMemberSignals(supabase, userId),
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

  return applyTypeDiversity(scored);
}
