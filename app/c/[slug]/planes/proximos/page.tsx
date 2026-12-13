import Link from "next/link";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { PlanesSubtabs } from "@/components/planes/planes-subtabs";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Card } from "@/components/ui/card";
import { getMemberCommunities } from "@/lib/communities/service";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { listUpcomingRsvps } from "@/lib/rsvp/service";
import type { RsvpStatus } from "@/lib/policy";
import { formatDay, formatClock } from "@/lib/time/zone";

// Reads the member's own upcoming RSVPs per request - never prerendered.
export const instant = false;

type UpcomingPlansPageProps = {
  params: Promise<{ slug: string }>;
};

const STATUS_LABELS: Record<RsvpStatus, string> = {
  going: "voy",
  maybe: "quizás",
  waitlist: "en lista de espera",
  not_going: "no voy",
  cancelled: "no voy",
};

/** "Mis planes > próximos" (ticket 015): the member's own future RSVPs, soonest first. */
export default async function UpcomingPlansPage({ params }: UpcomingPlansPageProps) {
  const { slug } = await params;
  const ctx = await requireCommunityMember(slug);
  const [communities, upcoming] = await Promise.all([
    getMemberCommunities(ctx.supabase),
    listUpcomingRsvps(ctx.supabase, ctx.userId, ctx.communityId),
  ]);

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <main className="flex-1 space-y-4 px-5 pt-6 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">mis planes</p>
          <h1 className="text-3xl font-semibold tracking-tight lowercase">próximos</h1>
        </header>

        <PlanesSubtabs communitySlug={slug} active="proximos" />

        {upcoming.length === 0 ? (
          <p className="text-text-muted">
            todavía no te anotaste a ningún plan.{" "}
            <Link href={`/c/${slug}`} className="text-highlight underline">
              mirá los planes de esta semana
            </Link>
            .
          </p>
        ) : (
          <div className="space-y-3">
            {upcoming.map((rsvp) => (
              <div key={rsvp.eventId} className="space-y-1">
                <Link href={`/c/${slug}/events/${rsvp.eventId}`}>
                  <Card className="space-y-2">
                    <p className="text-lg font-medium">{rsvp.event.title}</p>
                    <p className="text-sm text-text-muted">
                      {formatDay(rsvp.event.startAt, ctx.communityTimeZone, {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      })}{" "}
                      ·{" "}
                      {formatClock(rsvp.event.startAt, ctx.communityTimeZone)}
                    </p>
                    <p className="text-sm text-highlight">
                      {STATUS_LABELS[rsvp.status]}
                      {rsvp.status === "waitlist" && rsvp.waitlistPosition ? ` · posición ${rsvp.waitlistPosition}` : ""}
                    </p>
                  </Card>
                </Link>
                {rsvp.status === "going" ? (
                  <Link href={`/c/${slug}/events/${rsvp.eventId}/ticket`} className="block px-1 text-right text-xs text-highlight underline">
                    mi entrada →
                  </Link>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </main>

      <MemberTabBar active="mis-planes" communitySlug={slug} />
    </div>
  );
}
