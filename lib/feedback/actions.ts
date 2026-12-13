"use server";

import { canSubmitFeedback } from "@/lib/policy";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { getMyRsvp } from "@/lib/rsvp/service";
import { hasSubmittedFeedback, submitFeedback } from "./service";
import { isFeedbackWindowOpen } from "./window";

export type SubmitFeedbackActionInput = {
  communitySlug: string;
  eventId: string;
  eventStartAt: string;
  eventEndAt: string | null;
  rating: number;
  hostRating: number;
  tags: string[];
  comment: string;
  seeAgainUserIds: string[];
};

export type SubmitFeedbackActionResult = { ok: true } | { ok: false; message: string };

/**
 * Re-checks everything submit_feedback() (the real enforcement) also
 * checks, so the form can show a clear message instead of a raw RPC
 * error - same pattern as every other write action in this app.
 */
export async function submitFeedbackAction(input: SubmitFeedbackActionInput): Promise<SubmitFeedbackActionResult> {
  const ctx = await requireCommunityMember(input.communitySlug);

  const [rsvpStatus, alreadySubmitted] = await Promise.all([
    getMyRsvp(ctx.supabase, input.eventId, ctx.userId),
    hasSubmittedFeedback(ctx.supabase, input.eventId, ctx.userId),
  ]);
  const windowOpen = isFeedbackWindowOpen({ startAt: input.eventStartAt, endAt: input.eventEndAt });

  if (!canSubmitFeedback({ rsvpStatus, alreadySubmitted, windowOpen })) {
    const message = alreadySubmitted
      ? "ya dejaste tu feedback para este plan."
      : rsvpStatus !== "going"
        ? "solo quienes fueron al plan pueden dejar feedback."
        : "el feedback de este plan no está abierto ahora.";
    return { ok: false, message };
  }

  if (input.rating < 1 || input.rating > 5 || input.hostRating < 1 || input.hostRating > 5) {
    return { ok: false, message: "elegí un puntaje del 1 al 5 para el plan y para el host." };
  }

  try {
    await submitFeedback(ctx.supabase, {
      eventId: input.eventId,
      rating: input.rating,
      hostRating: input.hostRating,
      tags: input.tags,
      comment: input.comment.trim() || null,
      seeAgainUserIds: input.seeAgainUserIds,
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "no pudimos guardar tu feedback." };
  }
}
