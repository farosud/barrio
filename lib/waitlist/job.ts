// The reusable core of GET /api/cron/waitlist (ticket P0G-14) - same split
// as lib/notifications/job.ts and lib/events/resync-job.ts: a thin
// typed wrapper over one idempotent SQL function
// (run_waitlist_cron() - see supabase/migrations/20261214160001_p0g14_
// waitlist_claims.sql), always called with a service-role client.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { WaitlistCronResult } from "./types";

type WaitlistCronRow = {
  offers_created: number;
  offers_expired: number;
  prompts_created: number;
  prompts_expired_to_maybe: number;
  prompts_expired_kept: number;
};

/**
 * Expires any waitlist offer or "¿seguís yendo?" prompt past its deadline
 * (advancing the waitlist/demoting to "maybe" as needed) and sends any new
 * offer or prompt that just became due. See docs/tickets/p0g-14-waitlist-
 * claims.md for why hourly cron granularity means a 6h/4h deadline can run
 * up to ~1h over - an accepted tradeoff, not a bug.
 */
export async function runWaitlistCron(supabase: SupabaseClient, now: Date = new Date()): Promise<WaitlistCronResult> {
  const { data, error } = await supabase.rpc("run_waitlist_cron", { p_now: now.toISOString() }).single();
  if (error) throw new Error(error.message);
  const row = data as WaitlistCronRow;
  return {
    offersCreated: row.offers_created,
    offersExpired: row.offers_expired,
    promptsCreated: row.prompts_created,
    promptsExpiredToMaybe: row.prompts_expired_to_maybe,
    promptsExpiredKept: row.prompts_expired_kept,
  };
}
