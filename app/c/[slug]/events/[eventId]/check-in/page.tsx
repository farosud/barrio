import { notFound } from "next/navigation";
import { CheckInScreen } from "@/components/checkin/check-in-screen";
import { BottomTabBar } from "@/components/ui/bottom-tab-bar";
import { Card } from "@/components/ui/card";
import { getEventDetail, isEventCohost } from "@/lib/events/service";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { getCheckinGuestList } from "@/lib/checkin/service";
import { canCheckIn } from "@/lib/policy";
import { checkinWindowOpensAt, checkinWindowState } from "@/lib/checkin/window";
import { attendancePhase } from "@/lib/reliability/window";
import { formatClock, formatDay } from "@/lib/time/zone";
import { isUuid } from "@/lib/events/ids";
import { BackBar } from "@/components/ui/page-header";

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
  const [event] = await Promise.all([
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
        <BackBar href={`/c/${slug}/events/${eventId}`} />
        <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
          <h1 className="text-title-detail lowercase">check-in</h1>
          <Card className="space-y-2">
            <p className="text-text-primary">el check-in es solo para quien organiza este plan.</p>
          </Card>
        </main>
        <BottomTabBar communitySlug={slug} />
      </div>
    );
  }

  const guestList = await getCheckinGuestList(ctx.supabase, eventId);
  // Say it up front instead of letting the host tap a button and get an error: the scanner and the check-in buttons wait for the window.
  const opensAt = checkinWindowState(event) === "not_open_yet" ? checkinWindowOpensAt(event) : null;
  const opensAtLabel = opensAt
    ? formatDay(opensAt, ctx.communityTimeZone, { weekday: "short", day: "numeric", month: "short" }) + " a las " + formatClock(opensAt, ctx.communityTimeZone)
    : null;

  return (
    <div className="flex flex-1 flex-col">
      <BackBar href={`/c/${slug}/events/${eventId}`} />
      <CheckInScreen
        communitySlug={slug}
        eventId={eventId}
        eventTitle={event.title}
        initialGuests={guestList}
        phase={attendancePhase({ startAt: event.startAt, endAt: event.endAt })}
        opensAtLabel={opensAtLabel}
      />
      <BottomTabBar communitySlug={slug} />
    </div>
  );
}
