"use server";

import { redirect } from "next/navigation";
import { requireCommunityMember } from "./require-community-member";
import { isUuid } from "./ids";
import { addCohost, removeCohost } from "./cohosts";

function fields(formData: FormData) {
  return {
    slug: String(formData.get("slug") ?? ""),
    eventId: String(formData.get("event_id") ?? ""),
    userId: String(formData.get("user_id") ?? ""),
  };
}

export async function addCohostAction(formData: FormData): Promise<void> {
  const { slug, eventId, userId } = fields(formData);
  const ctx = await requireCommunityMember(slug);
  const back = "/c/" + slug + "/events/" + eventId;
  if (!isUuid(eventId) || !isUuid(userId)) redirect(back + "?cohost=error");
  try {
    await addCohost(ctx.supabase, eventId, userId);
  } catch {
    redirect(back + "?cohost=error#coanfitriones");
  }
  redirect(back + "?cohost=added#coanfitriones");
}

export async function removeCohostAction(formData: FormData): Promise<void> {
  const { slug, eventId, userId } = fields(formData);
  const ctx = await requireCommunityMember(slug);
  const back = "/c/" + slug + "/events/" + eventId;
  if (!isUuid(eventId) || !isUuid(userId)) redirect(back + "?cohost=error");
  try {
    await removeCohost(ctx.supabase, eventId, userId);
  } catch {
    redirect(back + "?cohost=error#coanfitriones");
  }
  redirect(back + (userId === ctx.userId ? "?cohost=left" : "?cohost=removed#coanfitriones"));
}
