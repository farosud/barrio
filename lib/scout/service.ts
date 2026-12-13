import type { createClient } from "@/lib/supabase/server";
import type { EventType } from "@/lib/policy";
import { rankScoutSignals } from "./matching";
import type { ScoutCandidate, ScoutSignalRow } from "./types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

type ScoutSignalResultRow = {
  user_id: string;
  first_name: string;
  interests: string[] | null;
  attended_type_count: number;
  availability_fit: boolean;
  recent_invite_count: number;
  scout_enabled: boolean;
  recent_no_show_count: number;
};

/**
 * The scout preview for a plan the member is about to propose - calls
 * get_scout_signals() (supabase/migrations/20261213040002_ticket012_scout_signals.sql)
 * for the raw, non-private signals and ranks them with
 * lib/scout/matching.ts's rankScoutSignals(), the same function the unit
 * tests exercise directly.
 */
export async function getScoutPreview(
  supabase: SupabaseServerClient,
  input: { communityId: string; eventType: EventType; startAt: string },
): Promise<ScoutCandidate[]> {
  const { data, error } = await supabase.rpc("get_scout_signals", {
    p_community_id: input.communityId,
    p_event_type: input.eventType,
    p_start_at: input.startAt,
  });
  if (error) throw new Error(error.message);

  const rows: ScoutSignalRow[] = ((data ?? []) as ScoutSignalResultRow[]).map((row) => ({
    userId: row.user_id,
    firstName: row.first_name,
    interests: row.interests ?? [],
    attendedTypeCount: row.attended_type_count,
    availabilityFit: row.availability_fit,
    recentInviteCount: row.recent_invite_count,
    scoutEnabled: row.scout_enabled,
    recentNoShows: row.recent_no_show_count,
  }));

  return rankScoutSignals(rows, input.eventType);
}

export type ScoutInviteStatus = "pending" | "visible" | "revoked";

type EventInviteRow = {
  event_id: string;
  user_id: string;
  reason: string | null;
  status: ScoutInviteStatus;
};

/**
 * Stores the host's final scout list - calls create_scout_invites()
 * (supabase/migrations/20261213040003_ticket012_create_scout_invites.sql),
 * which re-derives each reason and re-checks opt-out/the weekly cap
 * server-side rather than trusting anything the client already rendered.
 * Only the ids are sent (ticket 012: "submitting stores only the
 * remaining member ids").
 */
export async function submitScoutInvites(
  supabase: SupabaseServerClient,
  eventId: string,
  userIds: string[],
): Promise<EventInviteRow[]> {
  if (userIds.length === 0) return [];
  const { data, error } = await supabase.rpc("create_scout_invites", {
    p_event_id: eventId,
    p_user_ids: userIds,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as EventInviteRow[];
}

export type ScoutInviteSummary = { invited: number; going: number; declined: number };

/**
 * "The host sees counts (invited, going, declined), never other members'
 * private data" (ticket 012 scope) - never selects the invitees' reasons
 * or any profile field, just the two counts.
 */
export async function getScoutInviteSummary(supabase: SupabaseServerClient, eventId: string): Promise<ScoutInviteSummary> {
  const { data: invites, error } = await supabase.from("event_invites").select("user_id").eq("event_id", eventId);
  if (error) throw new Error(error.message);

  const userIds = (invites ?? []).map((row) => row.user_id as string);
  if (userIds.length === 0) return { invited: 0, going: 0, declined: 0 };

  const { data: rsvpRows, error: rsvpError } = await supabase
    .from("rsvps")
    .select("user_id, status")
    .eq("event_id", eventId)
    .in("user_id", userIds);
  if (rsvpError) throw new Error(rsvpError.message);

  const going = (rsvpRows ?? []).filter((row) => row.status === "going").length;
  const declined = (rsvpRows ?? []).filter((row) => row.status === "not_going" || row.status === "cancelled").length;

  return { invited: userIds.length, going, declined };
}

/** The invitee's own invite for an event, once visible - RLS already hides a 'pending' one from them. */
export async function getMyScoutInvite(
  supabase: SupabaseServerClient,
  eventId: string,
  userId: string,
): Promise<{ reason: string } | null> {
  const { data, error } = await supabase
    .from("event_invites")
    .select("reason")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { reason: (data as { reason: string | null }).reason ?? "" } : null;
}
