"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canBlockUser } from "@/lib/policy";

export type MyBlock = { userId: string; firstName: string; blockedAt: string };

/** For /profile/blocks - calls get_my_blocks() (security definer), since the profiles RLS policy itself hides a blocked person's name even from the blocker. */
export async function listMyBlocks(supabase: Awaited<ReturnType<typeof createClient>>): Promise<MyBlock[]> {
  const { data, error } = await supabase.rpc("get_my_blocks");
  if (error) throw new Error(error.message);
  return ((data ?? []) as { user_id: string; first_name: string; blocked_at: string }[]).map((row) => ({
    userId: row.user_id,
    firstName: row.first_name,
    blockedAt: row.blocked_at,
  }));
}

async function requireUserId(): Promise<{ supabase: Awaited<ReturnType<typeof createClient>>; userId: string }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  return { supabase, userId: data.user.id };
}

/**
 * Calls block_user() (20261213110001_ticket014_block_user.sql), a
 * security definer function - not the direct `blocks` insert ticket 010
 * used, since blocking now also has to cancel any pending/visible scout
 * invite between the two (ticket 014 scope), which a plain client-side
 * insert has no way to reach. canBlockUser (lib/policy/visibility.ts)
 * mirrors the function's own self-block check, so the UI can skip the
 * round trip for the one case that can never succeed; a direct call
 * still gets the function's own friendly error either way.
 */
export async function blockUserAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUserId();
  const blockedId = String(formData.get("user_id") ?? "");
  const redirectTo = String(formData.get("redirect_to") ?? "/profile/blocks");

  if (blockedId && canBlockUser({ actorId: userId, targetId: blockedId })) {
    const { error } = await supabase.rpc("block_user", { p_target: blockedId });
    if (error) {
      redirect(safeRedirect(redirectTo, "error=block_failed"));
    }
  }

  redirect(safeRedirect(redirectTo, "blocked=1"));
}

export async function unblockUserAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUserId();
  const blockedId = String(formData.get("user_id") ?? "");

  await supabase.from("blocks").delete().eq("blocker_id", userId).eq("blocked_id", blockedId);

  redirect("/profile/blocks?unblocked=1");
}

/** Only ever a relative, same-origin path - never follows an absolute or protocol-relative URL from form input (same rule as lib/profile/actions.ts's dismissSocialsNudgeAction). */
function safeRedirect(path: string, query: string): string {
  const base = path.startsWith("/") && !path.startsWith("//") ? path : "/profile/blocks";
  return `${base}${base.includes("?") ? "&" : "?"}${query}`;
}
