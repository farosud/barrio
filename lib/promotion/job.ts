// The trusted-host part of `pnpm job:reminders` (scripts/job-reminders.ts),
// same shape as lib/reliability/job.ts. Takes a SupabaseClient built with the
// service role key: promote_trusted_hosts() is revoked from anon/authenticated
// on purpose.
import type { SupabaseClient } from "@supabase/supabase-js";

/** Calls promote_trusted_hosts(p_now) for every community on automatic promotion. Idempotent. Returns how many members were promoted. */
export async function promoteTrustedHosts(supabase: SupabaseClient, now: Date = new Date()): Promise<number> {
  const { data, error } = await supabase.rpc("promote_trusted_hosts", { p_now: now.toISOString() });
  if (error) throw new Error(error.message);
  return (data as number | null) ?? 0;
}
