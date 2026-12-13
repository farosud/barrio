import type { createClient } from "@/lib/supabase/server";
import type { RsvpStatus } from "@/lib/policy";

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

/** How many members are currently "going" - the number shown as "X de N" on cards and detail. */
export async function getGoingCount(supabase: SupabaseServerClient, eventId: string): Promise<number> {
  const { count, error } = await supabase
    .from("rsvps")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .eq("status", "going");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export type SetRsvpResult = { status: RsvpStatus };

/** Calls supabase/migrations/20261213030001_ticket008_set_rsvp.sql's set_rsvp() - see that function for the capacity/waitlist rules. */
export async function setRsvp(supabase: SupabaseServerClient, eventId: string, status: RsvpStatus): Promise<SetRsvpResult> {
  const { data, error } = await supabase.rpc("set_rsvp", { p_event_id: eventId, p_status: status }).single();
  if (error) throw new Error(error.message);
  return { status: (data as { status: RsvpStatus }).status };
}
