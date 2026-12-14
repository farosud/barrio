import type { createClient } from "@/lib/supabase/server";
import { getCheckinGuestList } from "@/lib/checkin/service";
import { memberLabel } from "@/lib/profile/labels";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type HostSummary = {
  going: number;
  maybe: number;
  waitlist: number;
  /** Names of the people going, alphabetical (get_checkin_guest_list: managers only, block-filtered). */
  guestNames: string[];
};

/** How many RSVPs of each kind a plan has. Pure so it is easy to test. */
export function countRsvpStatuses(statuses: string[]): Pick<HostSummary, "going" | "maybe" | "waitlist"> {
  return {
    going: statuses.filter((status) => status === "going").length,
    maybe: statuses.filter((status) => status === "maybe").length,
    waitlist: statuses.filter((status) => status === "waitlist").length,
  };
}

/**
 * What whoever manages a plan sees about its guests. RSVPs are readable by
 * managers through RLS (rsvps "read own or managed event"), and the names
 * come from the same function the check-in list uses, so blocks are respected.
 */
export async function getHostSummary(supabase: SupabaseServerClient, eventId: string): Promise<HostSummary> {
  const [rsvpResult, guests] = await Promise.all([
    supabase.from("rsvps").select("status").eq("event_id", eventId).in("status", ["going", "maybe", "waitlist"]),
    getCheckinGuestList(supabase, eventId),
  ]);
  if (rsvpResult.error) throw new Error(rsvpResult.error.message);
  const counts = countRsvpStatuses(((rsvpResult.data ?? []) as { status: string }[]).map((row) => row.status));
  return { ...counts, guestNames: guests.map((guest) => memberLabel(guest.displayName)) };
}
