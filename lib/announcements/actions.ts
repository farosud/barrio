"use server";

// Ticket 025: the Server Action behind "avisar a los invitados". Called
// directly from the client form (components/events/announcement-form.tsx),
// same pattern as lib/rsvp/actions.ts and lib/checkin/actions.ts - the form
// needs a plain result (message, how many are left) rather than a redirect.
//
// Every check here is repeated inside post_event_announcement(): this
// layer gives a clear message without a round trip, the SQL function is
// what actually enforces it.
import { revalidatePath } from "next/cache";
import { canAnnounce } from "@/lib/policy";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { getEventDetail, isEventCohost } from "@/lib/events/service";
import { postEventAnnouncement } from "./service";
import {
  ANNOUNCEMENT_DENIED_MESSAGE,
  announcementClosedReason,
  announcementErrorMessage,
  announcementSentMessage,
  validateAnnouncementBody,
} from "./validation";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENT_NOT_FOUND_MESSAGE = "no encontramos este plan.";

export type PostAnnouncementActionResult =
  | { ok: true; message: string; remaining: number }
  | { ok: false; message: string };

export async function postAnnouncementAction(
  communitySlug: string,
  eventId: string,
  rawBody: string,
): Promise<PostAnnouncementActionResult> {
  // Arguments of a Server Action are whatever the client sent.
  if (typeof communitySlug !== "string" || typeof eventId !== "string" || !UUID_PATTERN.test(eventId)) {
    return { ok: false, message: EVENT_NOT_FOUND_MESSAGE };
  }

  const ctx = await requireCommunityMember(communitySlug);

  const event = await getEventDetail(ctx.supabase, eventId, ctx.userId);
  if (!event || event.communityId !== ctx.communityId) {
    return { ok: false, message: EVENT_NOT_FOUND_MESSAGE };
  }

  const isCohost = await isEventCohost(ctx.supabase, event.id, ctx.userId);
  if (!canAnnounce({ role: ctx.role, isHost: event.hostId === ctx.userId, isCohost })) {
    return { ok: false, message: ANNOUNCEMENT_DENIED_MESSAGE };
  }

  const closedReason = announcementClosedReason({ status: event.status, startAt: event.startAt, endAt: event.endAt });
  if (closedReason) {
    return { ok: false, message: closedReason };
  }

  const validated = validateAnnouncementBody(rawBody);
  if (!validated.ok) {
    return { ok: false, message: validated.message };
  }

  try {
    const result = await postEventAnnouncement(ctx.supabase, event.id, validated.body);
    // The announcements list on the plan page is server-rendered: refresh it with this response.
    revalidatePath(`/c/${communitySlug}/events/${event.id}`);
    return { ok: true, message: announcementSentMessage(result.recipientCount), remaining: result.remaining };
  } catch (error) {
    return { ok: false, message: announcementErrorMessage(error instanceof Error ? error.message : null) };
  }
}
