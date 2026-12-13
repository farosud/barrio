// Ticket 022: thin wrappers around the SQL functions
// (supabase/migrations/20261213150002_ticket022_reliability_functions.sql).
import type { createClient } from "@/lib/supabase/server";
import { computeReliability, type AttendanceOutcome, type ReliabilitySummary } from "./score";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** The signed-in member's own reliability. The RPC takes no user id, so there is no way to ask about someone else. */
export async function getMyReliability(supabase: SupabaseServerClient, now: Date = new Date()): Promise<ReliabilitySummary> {
  const { data, error } = await supabase.rpc("get_my_reliability_outcomes", { p_now: now.toISOString() });
  if (error) throw new Error(error.message);
  const outcomes: AttendanceOutcome[] = ((data ?? []) as { event_id: string; ended_at: string; outcome: AttendanceOutcome["outcome"] }[]).map((row) => ({
    eventId: row.event_id,
    endedAt: row.ended_at,
    outcome: row.outcome,
  }));
  return computeReliability(outcomes, now);
}

export type NoShowResult = { rsvpId: string; displayName: string; noShow: boolean };

type NoShowRow = { rsvp_id: string; display_name: string; no_show: boolean };

function mapRow(row: NoShowRow): NoShowResult {
  return { rsvpId: row.rsvp_id, displayName: row.display_name, noShow: row.no_show };
}

export async function markNoShow(supabase: SupabaseServerClient, rsvpId: string): Promise<NoShowResult> {
  const { data, error } = await supabase.rpc("mark_no_show", { p_rsvp_id: rsvpId }).single();
  if (error) throw new Error(error.message);
  return mapRow(data as NoShowRow);
}

export async function clearNoShow(supabase: SupabaseServerClient, rsvpId: string): Promise<NoShowResult> {
  const { data, error } = await supabase.rpc("clear_no_show", { p_rsvp_id: rsvpId }).single();
  if (error) throw new Error(error.message);
  return mapRow(data as NoShowRow);
}
