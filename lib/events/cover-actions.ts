"use server";

import { revalidatePath } from "next/cache";
import { isUuid } from "./ids";
import { coverErrorMessage, isCoverPathFor } from "./cover";
import { requireCommunityMember } from "./require-community-member";

export type SetCoverResult = { ok: true } | { ok: false; message: string };

/**
 * P0 gap (spec 3.6): points an event at a cover the browser already uploaded
 * to the event-covers bucket, or clears it (path null). The file goes up
 * straight from the browser under the member's own session (a Server Action
 * body is capped at 1 MB), and the storage policies decide whether that upload
 * is allowed; set_event_cover() then re-checks that the caller manages the
 * event and that the file exists under this event's folder.
 */
export async function setEventCoverAction(input: { slug: string; eventId: string; path: string | null }): Promise<SetCoverResult> {
  if (!isUuid(input.eventId)) return { ok: false, message: coverErrorMessage("") };
  const ctx = await requireCommunityMember(input.slug);

  if (input.path !== null && !isCoverPathFor(input.path, ctx.communityId, input.eventId)) {
    return { ok: false, message: coverErrorMessage("") };
  }

  const { error } = await ctx.supabase.rpc("set_event_cover", { p_event_id: input.eventId, p_cover_path: input.path });
  if (error) return { ok: false, message: coverErrorMessage(error.message) };

  revalidatePath(`/c/${input.slug}/events/${input.eventId}`);
  return { ok: true };
}
