// The wave-opening job behind `pnpm job:waves` (scripts/job-waves.ts), also
// run by `pnpm job:reminders`. Same shape as lib/promotion/job.ts. Takes a
// SupabaseClient built with the service role key: open_due_waves() is
// revoked from anon/authenticated on purpose.
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Calls open_due_waves(p_now): opens every scheduled wave whose open date has
 * passed, through the same path as the admin's manual open (same notices).
 * Idempotent. Returns how many waves were opened by this run.
 */
export async function openDueWaves(supabase: SupabaseClient, now: Date = new Date()): Promise<number> {
  const { data, error } = await supabase.rpc("open_due_waves", { p_now: now.toISOString() });
  if (error) throw new Error(error.message);
  return (data as number | null) ?? 0;
}
