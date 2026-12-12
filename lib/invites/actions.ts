"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCommunityBySlug } from "@/lib/communities/service";
import { createInvite, revokeInvite, rotateInviteLink } from "./service";

function slugFrom(formData: FormData): string {
  return String(formData.get("slug") ?? "").trim();
}

export async function createInviteAction(formData: FormData): Promise<void> {
  const slug = slugFrom(formData);
  const supabase = await createClient();
  const community = await getCommunityBySlug(supabase, slug);
  if (!community) redirect(`/c/${slug}/invites?error=invite_failed`);

  try {
    await createInvite(supabase, { communityId: community.id });
  } catch {
    redirect(`/c/${slug}/invites?error=invite_failed`);
  }

  redirect(`/c/${slug}/invites`);
}

export async function revokeInviteAction(formData: FormData): Promise<void> {
  const slug = slugFrom(formData);
  const inviteId = String(formData.get("invite_id") ?? "");
  const supabase = await createClient();

  try {
    await revokeInvite(supabase, inviteId);
  } catch {
    redirect(`/c/${slug}/invites?error=invite_failed`);
  }

  redirect(`/c/${slug}/invites`);
}

export async function rotateInviteAction(formData: FormData): Promise<void> {
  const slug = slugFrom(formData);
  const inviteId = String(formData.get("invite_id") ?? "");
  const supabase = await createClient();

  try {
    await rotateInviteLink(supabase, inviteId);
  } catch {
    redirect(`/c/${slug}/invites?error=invite_failed`);
  }

  redirect(`/c/${slug}/invites`);
}
