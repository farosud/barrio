// Ticket 020: thin wrappers around the SQL functions
// (supabase/migrations/20261213130002_ticket020_checkin_functions.sql,
// ...130003_ticket020_checkin_actions.sql) - same shape as every other
// P0b service module (lib/rsvp/service.ts, lib/approvals/service.ts).
import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type CheckInResult = {
  rsvpId: string;
  displayName: string;
  alreadyCheckedIn: boolean;
  checkedInAt: string;
};

type CheckInRow = {
  rsvp_id: string;
  display_name: string;
  already_checked_in: boolean;
  checked_in_at: string;
};

function mapCheckInRow(row: CheckInRow): CheckInResult {
  return {
    rsvpId: row.rsvp_id,
    displayName: row.display_name,
    alreadyCheckedIn: row.already_checked_in,
    checkedInAt: row.checked_in_at,
  };
}

/** "mi entrada": returns the caller's own token for this event, minting one the first time it's asked for. */
export async function getOrCreateMyCheckinToken(supabase: SupabaseServerClient, eventId: string): Promise<string> {
  const { data, error } = await supabase.rpc("get_or_create_my_checkin_token", { p_event_id: eventId });
  if (error) throw new Error(error.message);
  return data as string;
}

/** The caller's own check-in state for an event they're going to - read directly, same RLS as any other own-row rsvp select. */
export async function getMyCheckinStatus(
  supabase: SupabaseServerClient,
  eventId: string,
  userId: string,
): Promise<{ status: string; checkedInAt: string | null } | null> {
  const { data, error } = await supabase
    .from("rsvps")
    .select("status, checked_in_at")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return { status: data.status as string, checkedInAt: data.checked_in_at as string | null };
}

export async function checkInByToken(supabase: SupabaseServerClient, eventId: string, token: string): Promise<CheckInResult> {
  const { data, error } = await supabase.rpc("check_in_by_token", { p_event_id: eventId, p_token: token }).single();
  if (error) throw new Error(error.message);
  return mapCheckInRow(data as CheckInRow);
}

export async function checkInRsvp(supabase: SupabaseServerClient, rsvpId: string): Promise<CheckInResult> {
  const { data, error } = await supabase.rpc("check_in_rsvp", { p_rsvp_id: rsvpId }).single();
  if (error) throw new Error(error.message);
  return mapCheckInRow(data as CheckInRow);
}

export async function undoCheckIn(supabase: SupabaseServerClient, rsvpId: string): Promise<CheckInResult> {
  const { data, error } = await supabase.rpc("undo_check_in", { p_rsvp_id: rsvpId }).single();
  if (error) throw new Error(error.message);
  return mapCheckInRow(data as CheckInRow);
}

export type GuestListRow = {
  rsvpId: string;
  userId: string;
  displayName: string;
  checkedInAt: string | null;
  checkInMethod: "qr" | "manual" | null;
  /** Ticket 022: an active no-show mark on this RSVP (the host's own marks and the job's). */
  noShow: boolean;
  noShowSource: "auto" | "host" | null;
};

/** The host's manual check-in list - every going RSVP for the event, block-filtered (get_checkin_guest_list()). */
export async function getCheckinGuestList(supabase: SupabaseServerClient, eventId: string): Promise<GuestListRow[]> {
  const { data, error } = await supabase.rpc("get_checkin_guest_list", { p_event_id: eventId });
  if (error) throw new Error(error.message);
  return ((data ?? []) as {
    rsvp_id: string;
    user_id: string;
    display_name: string;
    checked_in_at: string | null;
    check_in_method: "qr" | "manual" | null;
    no_show: boolean;
    no_show_source: "auto" | "host" | null;
  }[]).map((row) => ({
    rsvpId: row.rsvp_id,
    userId: row.user_id,
    displayName: row.display_name,
    checkedInAt: row.checked_in_at,
    checkInMethod: row.check_in_method,
    noShow: row.no_show,
    noShowSource: row.no_show_source,
  }));
}
