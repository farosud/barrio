"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { answerGoingConfirmation, claimWaitlistOffer } from "./service";

/** "lo quiero" on the event detail page. Same shape as cancelPlanFormAction (lib/events/actions.ts): the mutation inside try/catch, the redirect outside. */
export async function claimWaitlistOfferFormAction(formData: FormData): Promise<void> {
  const slug = String(formData.get("slug") ?? "");
  const eventId = String(formData.get("event_id") ?? "");
  const offerId = String(formData.get("offer_id") ?? "");

  const ctx = await requireCommunityMember(slug);

  try {
    await claimWaitlistOffer(ctx.supabase, offerId);
  } catch {
    redirect(`/c/${slug}/events/${eventId}?error=offer_failed`);
  }

  // The RSVP status and the waitlist-offer card both come from this same
  // path - make sure the redirect below never serves a page cached from
  // before the claim.
  revalidatePath(`/c/${slug}/events/${eventId}`);
  redirect(`/c/${slug}/events/${eventId}?claimed=1`);
}

/** "sí, sigo yendo" / "no, bajo mi lugar". */
export async function answerGoingConfirmationFormAction(formData: FormData): Promise<void> {
  const slug = String(formData.get("slug") ?? "");
  const eventId = String(formData.get("event_id") ?? "");
  const promptId = String(formData.get("prompt_id") ?? "");
  const answer = String(formData.get("answer") ?? "");

  if (answer !== "yes" && answer !== "no") {
    redirect(`/c/${slug}/events/${eventId}?error=prompt_failed`);
  }

  const ctx = await requireCommunityMember(slug);

  try {
    await answerGoingConfirmation(ctx.supabase, promptId, answer);
  } catch {
    redirect(`/c/${slug}/events/${eventId}?error=prompt_failed`);
  }

  revalidatePath(`/c/${slug}/events/${eventId}`);
  redirect(`/c/${slug}/events/${eventId}?answered=${answer}`);
}
