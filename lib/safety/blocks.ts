"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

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
 * Direct insert against `blocks` (20261213070001's RLS - own row, no other
 * invariant needed, same shape as profile_private's own-row policies)
 * rather than a security definer function - blocking has nothing left to
 * validate beyond "blocker_id = auth.uid()", which the table's own FKs and
 * blocks_not_self check already cover.
 */
export async function blockUserAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUserId();
  const blockedId = String(formData.get("user_id") ?? "");
  const redirectTo = String(formData.get("redirect_to") ?? "/profile/blocks");

  if (blockedId && blockedId !== userId) {
    await supabase.from("blocks").insert({ blocker_id: userId, blocked_id: blockedId });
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
