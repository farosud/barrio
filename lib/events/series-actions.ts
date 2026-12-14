"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canManageEvent } from "@/lib/policy";
import { requireCommunityMember } from "./require-community-member";
import { isUuid } from "./ids";
import { cancelPlanCascade, getEventDetail, isEventCohost } from "./service";
import { cancellableSeriesDates, listSeriesDates } from "./series";

/**
 * "cancelar toda la serie", from any date of a weekly series: cancels every
 * upcoming date through the same cancel_plan_cascade() the single-plan cancel
 * uses (so each date's guests get their notice and each call re-checks who
 * may cancel). A date this person cannot cancel (e.g. a co-host of only one
 * date) is skipped and counted. Past dates are left alone.
 */
export async function cancelSeriesFormAction(formData: FormData): Promise<void> {
  const slug = String(formData.get("slug") ?? "");
  const eventId = String(formData.get("event_id") ?? "");
  const note = String(formData.get("note") ?? "").trim() || null;
  const back = `/c/${slug}/events/${eventId}`;
  if (!isUuid(eventId)) redirect(`/c/${slug}`);

  const ctx = await requireCommunityMember(slug);
  const event = await getEventDetail(ctx.supabase, eventId, ctx.userId);
  if (!event || event.communityId !== ctx.communityId || !event.repeatGroupId) redirect(back + "?error=cancel_denied");

  const isCohost = await isEventCohost(ctx.supabase, eventId, ctx.userId);
  if (!canManageEvent({ role: ctx.role, isHost: event.hostId === ctx.userId, isCohost })) {
    redirect(back + "?error=cancel_denied");
  }

  const dates = cancellableSeriesDates(await listSeriesDates(ctx.supabase, ctx.communityId, event.repeatGroupId), new Date());
  let cancelled = 0;
  let skipped = 0;
  for (const date of dates) {
    try {
      await cancelPlanCascade(ctx.supabase, date.id, note);
      cancelled += 1;
    } catch {
      skipped += 1;
    }
  }

  revalidatePath(back);
  redirect(`${back}?series_cancelled=${cancelled}${skipped > 0 ? `&series_skipped=${skipped}` : ""}`);
}
