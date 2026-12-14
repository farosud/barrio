"use server";

import { redirect } from "next/navigation";
import { requirePlatformStaff } from "./access";
import { adminErrorCode } from "./errors";
import { suspendCommunity, suspendUser, unsuspendCommunity, unsuspendUser } from "./service";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

/** Runs an /admin write, then redirects back with ?ok=<code> or ?error=<code> (never the raw message). */
async function run(okCode: string, work: () => Promise<void>, formData: FormData): Promise<never> {
  const q = text(formData, "q");
  let failure: string | null = null;
  try {
    await work();
  } catch (error) {
    failure = adminErrorCode(error);
  }
  const base = q ? `/admin?q=${encodeURIComponent(q)}` : "/admin";
  const joiner = base.includes("?") ? "&" : "?";
  redirect(failure ? `${base}${joiner}error=${failure}` : `${base}${joiner}ok=${okCode}`);
}

export async function suspendUserAction(formData: FormData): Promise<void> {
  const ctx = await requirePlatformStaff();
  const targetUserId = text(formData, "user_id");
  const reason = text(formData, "reason");
  await run("user_suspended", () => suspendUser(ctx.supabase, targetUserId, reason), formData);
}

export async function unsuspendUserAction(formData: FormData): Promise<void> {
  const ctx = await requirePlatformStaff();
  const targetUserId = text(formData, "user_id");
  const reason = text(formData, "reason");
  await run("user_unsuspended", () => unsuspendUser(ctx.supabase, targetUserId, reason), formData);
}

export async function suspendCommunityAction(formData: FormData): Promise<void> {
  const ctx = await requirePlatformStaff();
  const targetCommunityId = text(formData, "community_id");
  const reason = text(formData, "reason");
  await run("community_suspended", () => suspendCommunity(ctx.supabase, targetCommunityId, reason), formData);
}

export async function unsuspendCommunityAction(formData: FormData): Promise<void> {
  const ctx = await requirePlatformStaff();
  const targetCommunityId = text(formData, "community_id");
  const reason = text(formData, "reason");
  await run("community_unsuspended", () => unsuspendCommunity(ctx.supabase, targetCommunityId, reason), formData);
}
