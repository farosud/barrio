import { notFound } from "next/navigation";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { CheckInScreen } from "@/components/checkin/check-in-screen";
import { BottomTabBar } from "@/components/ui/bottom-tab-bar";
import { Card } from "@/components/ui/card";
import { getMemberCommunities } from "@/lib/communities/service";
import { getEventDetail, isEventCohost } from "@/lib/events/service";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { getCheckinGuestList } from "@/lib/checkin/service";
import { canCheckIn } from "@/lib/policy";
import { attendancePhase } from "@/lib/reliability/window";
import { isUuid } from "@/lib/events/ids";

// Reads the member's session, event and guest list per request - never prerendered.
export const instant = false;

type CheckInPageProps = {
  params: Promise<{ slug: string; eventId: string }>;
};

/**
 * Ticket 020's host check-in screen: a camera scanner plus the manual
 * guest list, host/co-host/organizer/admin only (canCheckIn - the exact
 * same set as canManageEvent, mirroring manages_event()). Anyone else
 * sees a clear "not for you" state, same pattern as the approval queue.
 */
export default async function CheckInPage({ params }: CheckInPageProps) {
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

  const isCohost = await isEventCohost(ctx.supabase, eventId, ctx.userId);
  const allowed = canCheckIn({ role: ctx.role, isHost: event.hostId === ctx.userId, isCohost });

  if (!allowed) {
    return (
      <div className="flex flex-1 flex-col">
        <CommunitySwitcher communities={communities} currentSlug={slug} />
        <main className="flex-1 space-y-4 px-5 pt-2 pb-10">
          <h1 className="text-2xl font-semibold tracking-tight lowercase">check-in</h1>
          <Card className="space-y-2">
            <p className="text-text-primary">el check-in es solo para quien organiza este plan.</p>
          </Card>
        </main>
        <BottomTabBar communitySlug={slug} />
      </div>
    );
  }

  const guestList = await getCheckinGuestList(ctx.supabase, eventId);

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <CheckInScreen
        communitySlug={slug}
        eventId={eventId}
        eventTitle={event.title}
        initialGuests={guestList}
        phase={attendancePhase({ startAt: event.startAt, endAt: event.endAt })}
      />
      <BottomTabBar communitySlug={slug} />
    </div>
  );
}
