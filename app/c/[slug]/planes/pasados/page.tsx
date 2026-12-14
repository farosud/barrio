import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { PlanesSubtabs } from "@/components/planes/planes-subtabs";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Card } from "@/components/ui/card";
import { HostedPlanList } from "@/components/planes/hosted-plan-list";
import { listHostedPlans } from "@/lib/events/hosted";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { listPastGoingEvents } from "@/lib/feedback/service";
import { formatDay } from "@/lib/time/zone";
import { SectionLabel } from "@/components/ui/section-label";

// Reads the member's own RSVP/feedback history per request - never prerendered.
export const instant = false;

type PastPlansPageProps = {
  params: Promise<{ slug: string }>;
};

/** "Mis planes > pasados" (ticket 009 scope): where a member reaches pending feedback. */
export default async function PastPlansPage({ params }: PastPlansPageProps) {
  const { slug } = await params;
  const ctx = await requireCommunityMember(slug);
  const [events, hosted] = await Promise.all([
    listPastGoingEvents(ctx.supabase, ctx.communityId, ctx.userId),
    listHostedPlans(ctx.supabase, ctx.userId, ctx.communityId),
  ]);
  const hostedPastIds = new Set(hosted.past.map((event) => event.id));
  const attended = events.filter((event) => !hostedPastIds.has(event.id));

  return (
    <div className="flex flex-1 flex-col">
      <main className="flex-1 space-y-4 px-[22px] pt-6 pb-10">
        <header className="space-y-1">
          <h1 className="text-title lowercase">pasados</h1>
        </header>

        <PlanesSubtabs communitySlug={slug} active="pasados" />

        {hosted.past.length > 0 ? (
          <section className="space-y-3">
            <SectionLabel>los que organizaste</SectionLabel>
            <HostedPlanList communitySlug={slug} timeZone={ctx.communityTimeZone} events={hosted.past} />
          </section>
        ) : null}

        {hosted.past.length > 0 && attended.length > 0 ? <SectionLabel spacing="group">a los que fuiste</SectionLabel> : null}

        {attended.length === 0 ? (
          hosted.past.length > 0 ? null : (
            <EmptyState title={`todavía no fuiste a ningún plan en ${ctx.communityName}.`} description="cuando vayas a uno, queda guardado acá para que dejes tu feedback." />
          )
        ) : (
          <div className="space-y-3">
            {attended.map((event) => (
              <Card key={event.id} className="space-y-2">
                <p className="text-heading">{event.title}</p>
                <p className="text-secondary text-text-secondary">
                  {formatDay(event.startAt, ctx.communityTimeZone, { weekday: "short", day: "numeric", month: "short" })}
                </p>
                {event.feedbackSubmitted ? (
                  <p className="text-secondary text-text-secondary">ya dejaste tu feedback →</p>
                ) : event.feedbackWindowOpen ? (
                  <Link href={`/c/${slug}/events/${event.id}/feedback`} className="text-secondary text-highlight underline">
                    dejá tu feedback →
                  </Link>
                ) : (
                  <p className="text-secondary text-text-secondary">se cerró la ventana de feedback.</p>
                )}
              </Card>
            ))}
          </div>
        )}
      </main>

      <MemberTabBar active="planes" communitySlug={slug} />
    </div>
  );
}
