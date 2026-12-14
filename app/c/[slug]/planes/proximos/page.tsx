import Link from "next/link";
import { ButtonLink } from "@/components/ui/button-link";
import { EmptyState } from "@/components/ui/empty-state";
import { PlanesSubtabs } from "@/components/planes/planes-subtabs";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Card } from "@/components/ui/card";
import { HostedPlanList } from "@/components/planes/hosted-plan-list";
import { listHostedPlans } from "@/lib/events/hosted";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { listUpcomingRsvps } from "@/lib/rsvp/service";
import type { RsvpStatus } from "@/lib/policy";
import { formatDay, formatClock } from "@/lib/time/zone";
import { SectionLabel } from "@/components/ui/section-label";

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
  const [rsvps, hosted] = await Promise.all([
    listUpcomingRsvps(ctx.supabase, ctx.userId, ctx.communityId),
    listHostedPlans(ctx.supabase, ctx.userId, ctx.communityId),
  ]);
  // A plan the member hosts is listed once, under "los que organizás".
  const hostedIds = new Set([...hosted.pending, ...hosted.upcoming].map((event) => event.id));
  const upcoming = rsvps.filter((rsvp) => !hostedIds.has(rsvp.eventId));
  const hostsAnything = hosted.pending.length + hosted.upcoming.length > 0;

  return (
    <div className="flex flex-1 flex-col">
      <main className="flex-1 space-y-4 px-[22px] pt-6 pb-10">
        <header className="space-y-1">
          <h1 className="text-title lowercase">próximos</h1>
        </header>

        <PlanesSubtabs communitySlug={slug} active="proximos" />

        {hosted.pending.length > 0 ? (
          <section className="space-y-3">
            <SectionLabel>esperando aprobación</SectionLabel>
            <HostedPlanList communitySlug={slug} timeZone={ctx.communityTimeZone} events={hosted.pending} />
          </section>
        ) : null}

        {hosted.upcoming.length > 0 ? (
          <section className="space-y-3">
            <SectionLabel>los que organizás</SectionLabel>
            <HostedPlanList communitySlug={slug} timeZone={ctx.communityTimeZone} events={hosted.upcoming} />
          </section>
        ) : null}

        {hostsAnything && upcoming.length > 0 ? <SectionLabel spacing="group">a los que vas</SectionLabel> : null}

        {upcoming.length === 0 ? (
          hostsAnything ? null : (
            <EmptyState
              title="todavía no te anotaste a ningún plan."
              description="mirá lo que hay esta semana y sumate a uno."
              action={
                <ButtonLink href={`/c/${slug}`} variant="secondary" size="md">
                  mirá los planes de esta semana
                </ButtonLink>
              }
            />
          )
        ) : (
          <div className="space-y-3">
            {upcoming.map((rsvp) => (
              <div key={rsvp.eventId} className="space-y-1">
                <Link href={`/c/${slug}/events/${rsvp.eventId}`}>
                  <Card className="space-y-2">
                    <p className="text-heading">{rsvp.event.title}</p>
                    <p className="text-secondary text-text-secondary">
                      {formatDay(rsvp.event.startAt, ctx.communityTimeZone, {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      })}{" "}
                      ·{" "}
                      {formatClock(rsvp.event.startAt, ctx.communityTimeZone)}
                    </p>
                    <p className="text-secondary text-highlight">
                      {STATUS_LABELS[rsvp.status]}
                      {rsvp.status === "waitlist" && rsvp.waitlistPosition ? ` · posición ${rsvp.waitlistPosition}` : ""}
                    </p>
                  </Card>
                </Link>
                {rsvp.status === "going" ? (
                  <Link href={`/c/${slug}/events/${rsvp.eventId}/ticket`} className="block px-1 text-right text-caption text-highlight underline">
                    mi entrada →
                  </Link>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </main>

      <MemberTabBar active="planes" communitySlug={slug} />
    </div>
  );
}
