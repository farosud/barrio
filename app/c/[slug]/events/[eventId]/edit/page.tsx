import { notFound, redirect } from "next/navigation";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { CoverSection } from "@/components/events/cover-section";
import { EditEventForm } from "@/components/events/edit-event-form";
import { isCoverPath } from "@/lib/events/cover";
import { getCoverSignedUrl } from "@/lib/events/cover-url";
import { getMemberCommunities } from "@/lib/communities/service";
import { getEventDetail, getHostRole, isEventCohost } from "@/lib/events/service";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { getGoingCount } from "@/lib/rsvp/service";
import { canManageEvent } from "@/lib/policy";
import { isUuid } from "@/lib/events/ids";

// Reads the member's session, community and event per request - never prerendered.
export const instant = false;

type EditEventPageProps = {
  params: Promise<{ slug: string; eventId: string }>;
};

/**
 * "editar plan" (ticket 013) - the host, a co-host, or an organizer/admin
 * only; anyone else, or a plan that's already rejected/cancelled, is sent
 * back to the event page instead of seeing the form.
 */
export default async function EditEventPage({ params }: EditEventPageProps) {
  const { slug, eventId } = await params;
  if (!isUuid(eventId)) notFound();
  const ctx = await requireCommunityMember(slug);
  const [communities, event] = await Promise.all([
    getMemberCommunities(ctx.supabase),
    getEventDetail(ctx.supabase, eventId, ctx.userId),
  ]);

  if (!event || event.communityId !== ctx.communityId) {
    notFound();
  }

  const [isCohost, goingCount, hostRole] = await Promise.all([
    isEventCohost(ctx.supabase, eventId, ctx.userId),
    getGoingCount(ctx.supabase, eventId),
    getHostRole(ctx.supabase, ctx.communityId, event.hostId),
  ]);

  const canManage = canManageEvent({ role: ctx.role, isHost: event.hostId === ctx.userId, isCohost });
  if (!canManage || (event.status !== "pending_approval" && event.status !== "published")) {
    redirect(`/c/${slug}/events/${eventId}`);
  }

  const coverUrl = await getCoverSignedUrl(ctx.supabase, event.coverUrl);

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <EditEventForm communitySlug={slug} eventId={eventId} event={event} hostRole={hostRole} goingCount={goingCount} timeZone={ctx.communityTimeZone} />
      <CoverSection
        slug={slug}
        communityId={ctx.communityId}
        eventId={eventId}
        currentPath={isCoverPath(event.coverUrl) ? event.coverUrl : null}
        currentUrl={coverUrl}
      />
    </div>
  );
}
