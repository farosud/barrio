"use server";

// P0 gap (spec 3.1): account deletion with a 14-day grace period.
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * "eliminar mi cuenta" (app/profile/eliminar-cuenta - the confirm screen
 * itself is the "are you sure" step; this is only reachable from its own
 * button). request_account_deletion() just sets deletion_requested_at -
 * nothing else changes yet, and nothing is deleted for 14 days
 * (lib/policy/account.ts's ACCOUNT_DELETION_GRACE_DAYS, enforced by the
 * hourly hard-delete job). Restorable by signing back in
 * (lib/auth/service.ts's restoreAccountIfPending) or the explicit
 * "cancelar eliminación" button (cancelAccountDeletionAction below).
 * Signs the member out right after, same as any other account-ending
 * action in this app.
 */
export async function requestAccountDeletionAction(): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    redirect("/welcome");
  }

  const { error } = await supabase.rpc("request_account_deletion");
  if (error) {
    redirect("/profile/eliminar-cuenta?error=1");
  }

  await supabase.auth.signOut();
  redirect("/welcome?account_deleted=1");
}

/**
 * The explicit "cancelar eliminación" button - reachable from the "tu
 * cuenta se va a borrar" screen (app/page.tsx) a session that is still
 * signed in (another device or tab than the one that requested deletion)
 * lands on. Mirrors cancel_account_deletion()'s own idempotency: a no-op
 * if nothing is pending.
 */
export async function cancelAccountDeletionAction(): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    redirect("/welcome");
  }

  await supabase.rpc("cancel_account_deletion");
  redirect("/");
}
