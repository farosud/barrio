// Account deletion's hard-delete job (spec 3.1, P0G-11): 14 days after
// `deletion_requested_at`, permanently remove the account.
//
// `hard_delete_due_accounts()` (service role only, see this ticket's
// migration) does every table write that belongs inside a single SQL
// transaction: nulls feedback's free-text comment (ratings/host_rating/
// tags stay for get_feedback_aggregate()), and deletes profile_private,
// profiles, agent_tokens and push_subscriptions. It hands back the user
// ids that are ready for the one step SQL cannot do -
// `supabase.auth.admin.deleteUser()` - which removes `auth.users` and,
// through ticket 002's own `on delete cascade`, every remaining row still
// linked to `public.users` (preferences, memberships, notifications,
// calendar feed tokens, feed hides/less-types, see_again_picks, scout
// invites...). RSVPs, past hosted events and feedback ratings survive,
// anonymized by this ticket's FK changes (`on delete set null`) - never
// deleted by this job.
//
// Idempotent: a user id the admin API fails to delete now (or that an
// earlier, interrupted run already fully removed) is simply picked up
// again by the next run's `hard_delete_due_accounts()` call, which only
// ever returns accounts that still exist with a stale
// `deletion_requested_at` - nothing here can run twice on the same account
// once `auth.admin.deleteUser()` has actually succeeded for it.
import type { SupabaseClient } from "@supabase/supabase-js";

export type HardDeleteSummary = { due: number; deleted: number; failed: number };

export async function hardDeleteDueAccounts(supabase: SupabaseClient, now: Date = new Date()): Promise<HardDeleteSummary> {
  const { data, error } = await supabase.rpc("hard_delete_due_accounts", { p_now: now.toISOString() });
  if (error) throw new Error(error.message);

  const dueIds = (data ?? []) as string[];
  let deleted = 0;
  let failed = 0;

  for (const userId of dueIds) {
    const { error: deleteError } = await supabase.auth.admin.deleteUser(userId);
    if (deleteError) {
      failed += 1;
      console.error(`account-deletion job: failed to delete auth user ${userId}`, deleteError);
    } else {
      deleted += 1;
    }
  }

  return { due: dueIds.length, deleted, failed };
}
