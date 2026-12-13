import { notFound } from "next/navigation";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { AuthShell } from "@/components/auth/auth-shell";
import { FeedbackForm } from "@/components/feedback/feedback-form";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { getMemberCommunities } from "@/lib/communities/service";
import { getEventDetail } from "@/lib/events/service";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { canSubmitFeedback } from "@/lib/policy";
import { getMyRsvp } from "@/lib/rsvp/service";
import { getEventAttendees, hasSubmittedFeedback } from "@/lib/feedback/service";
import { isFeedbackWindowOpen } from "@/lib/feedback/window";
import { isUuid } from "@/lib/events/ids";

// Reads the member's session, RSVP and the feedback window per request - never prerendered.
export const instant = false;

type FeedbackPageProps = {
  params: Promise<{ slug: string; eventId: string }>;
};

/** Ticket 009: "¿cómo estuvo?" - only a "going" attendee, within the 48-hour window, once per plan. */
export default async function FeedbackPage({ params }: FeedbackPageProps) {
  const { slug, eventId } = await params;
  if (!isUuid(eventId)) notFound();
  const ctx = await requireCommunityMember(slug);
  const [communities, event] = await Promise.all([getMemberCommunities(ctx.supabase), getEventDetail(ctx.supabase, eventId)]);

  if (!event || event.communityId !== ctx.communityId) {
    notFound();
  }

  const [rsvpStatus, alreadySubmitted] = await Promise.all([
    getMyRsvp(ctx.supabase, eventId, ctx.userId),
    hasSubmittedFeedback(ctx.supabase, eventId, ctx.userId),
  ]);
  const windowOpen = isFeedbackWindowOpen({ startAt: event.startAt, endAt: event.endAt });
  const allowed = canSubmitFeedback({ rsvpStatus, alreadySubmitted, windowOpen });

  if (!allowed) {
    const message = alreadySubmitted
      ? "ya dejaste tu feedback para este plan."
      : rsvpStatus !== "going"
        ? "solo quienes fueron a este plan pueden dejar feedback."
        : !windowOpen
          ? "el feedback de este plan no está abierto (se abre cuando termina y dura 48 horas)."
          : "no podés dejar feedback ahora.";
    return (
      <div className="flex flex-1 flex-col">
        <CommunitySwitcher communities={communities} currentSlug={slug} />
        <AuthShell title={event.title} subtitle={ctx.communityName}>
          <p className="text-text-primary">{message}</p>
        </AuthShell>
        <MemberTabBar communitySlug={slug} />
      </div>
    );
  }

  const attendees = await getEventAttendees(ctx.supabase, eventId);

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <FeedbackForm
        communitySlug={slug}
        eventId={event.id}
        eventTitle={event.title}
        eventStartAt={event.startAt}
        eventEndAt={event.endAt}
        attendees={attendees}
      />
      <MemberTabBar communitySlug={slug} />
    </div>
  );
}
