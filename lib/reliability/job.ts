// The reusable core of the no-show part of `pnpm job:reminders`
// (scripts/job-reminders.ts), same shape as lib/notifications/job.ts. Takes
// a SupabaseClient built with the service role key: mark_due_no_shows() is
// revoked from anon/authenticated on purpose.
import type { SupabaseClient } from "@supabase/supabase-js";

/** Calls mark_due_no_shows(p_now). Idempotent - see that function. Returns how many marks were newly written. */
export async function markDueNoShows(supabase: SupabaseClient, now: Date = new Date()): Promise<number> {
  const { data, error } = await supabase.rpc("mark_due_no_shows", { p_now: now.toISOString() });
  if (error) throw new Error(error.message);
  return (data as number | null) ?? 0;
}
