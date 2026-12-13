import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** Calls cancel_event() - manages_event()-gated, see supabase/migrations/20261213070004_ticket010_event_changes_and_rsvp.sql. Notifies every "going" RSVP (event_cancelled), never the waitlist. */
export async function cancelEvent(supabase: SupabaseServerClient, eventId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_event", { p_event_id: eventId });
  if (error) throw new Error(error.message);
}

export type RescheduleEventInput = {
  eventId: string;
  startAt?: string | null;
  endAt?: string | null;
  address?: string | null;
  onlineUrl?: string | null;
};

/** Calls reschedule_event() - only notifies going RSVPs (event_changed) when the time or place actually changed; a no-op resubmission sends nothing twice. */
export async function rescheduleEvent(supabase: SupabaseServerClient, input: RescheduleEventInput): Promise<void> {
  const { error } = await supabase.rpc("reschedule_event", {
    p_event_id: input.eventId,
    p_start_at: input.startAt ?? null,
    p_end_at: input.endAt ?? null,
    p_address: input.address ?? null,
    p_online_url: input.onlineUrl ?? null,
  });
  if (error) throw new Error(error.message);
}
