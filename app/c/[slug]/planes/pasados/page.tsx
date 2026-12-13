import Link from "next/link";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { PlanesSubtabs } from "@/components/planes/planes-subtabs";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Card } from "@/components/ui/card";
import { getMemberCommunities } from "@/lib/communities/service";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { listPastGoingEvents } from "@/lib/feedback/service";
import { formatDay } from "@/lib/time/zone";

// Reads the member's own RSVP/feedback history per request - never prerendered.
export const instant = false;

type PastPlansPageProps = {
  params: Promise<{ slug: string }>;
};

/** "Mis planes > pasados" (ticket 009 scope): where a member reaches pending feedback. */
export default async function PastPlansPage({ params }: PastPlansPageProps) {
  const { slug } = await params;
  const ctx = await requireCommunityMember(slug);
  const [communities, events] = await Promise.all([
    getMemberCommunities(ctx.supabase),
    listPastGoingEvents(ctx.supabase, ctx.communityId, ctx.userId),
  ]);

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <main className="flex-1 space-y-4 px-5 pt-6 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">mis planes</p>
          <h1 className="text-3xl font-semibold tracking-tight lowercase">pasados</h1>
        </header>

        <PlanesSubtabs communitySlug={slug} active="pasados" />

        {events.length === 0 ? (
          <p className="text-text-muted">todavía no fuiste a ningún plan en {ctx.communityName}.</p>
        ) : (
          <div className="space-y-3">
            {events.map((event) => (
              <Card key={event.id} className="space-y-2">
                <p className="text-lg font-medium">{event.title}</p>
                <p className="text-sm text-text-muted">
                  {formatDay(event.startAt, ctx.communityTimeZone, { weekday: "short", day: "numeric", month: "short" })}
                </p>
                {event.feedbackSubmitted ? (
                  <p className="text-sm text-text-muted">ya dejaste tu feedback →</p>
                ) : event.feedbackWindowOpen ? (
                  <Link href={`/c/${slug}/events/${event.id}/feedback`} className="text-sm text-highlight underline">
                    dejá tu feedback →
                  </Link>
                ) : (
                  <p className="text-sm text-text-muted">se cerró la ventana de feedback.</p>
                )}
              </Card>
            ))}
          </div>
        )}
      </main>

      <MemberTabBar active="mis-planes" communitySlug={slug} />
    </div>
  );
}
