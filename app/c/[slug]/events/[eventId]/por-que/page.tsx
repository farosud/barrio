import { notFound } from "next/navigation";
import { buttonClassName } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Card } from "@/components/ui/card";
import { BackBar } from "@/components/ui/page-header";
import { PendingSubmit } from "@/components/ui/pending-submit";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { getEventDetail } from "@/lib/events/service";
import { isUuid } from "@/lib/events/ids";
import { hideFromFeedAction } from "@/lib/feed/hide-actions";
import { lessOfTypeAction } from "@/lib/feed/less-actions";
import { reasonCandidates, scoreEvent } from "@/lib/feed/ranking";
import { getMemberSignals } from "@/lib/feed/service";
import { getGoingCount } from "@/lib/rsvp/service";

// Reads the member's session, event and own signals per request - never prerendered.
export const instant = false;

type WhyPageProps = {
  params: Promise<{ slug: string; eventId: string }>;
};

function listOrNothing(items: string[]): string {
  return items.length > 0 ? items.join(", ") : "todavía nada";
}

/**
 * "por qué te lo mostramos" (mockup 13), the simple version: the reasons that
 * are true for this member and this plan, the profile data they come from, and
 * the two ways to see less of it. The ordering score itself is never shown.
 */
export default async function WhyPage({ params }: WhyPageProps) {
  const { slug, eventId } = await params;
  if (!isUuid(eventId)) notFound();
  const ctx = await requireCommunityMember(slug);
  const [event, signals] = await Promise.all([getEventDetail(ctx.supabase, eventId, ctx.userId), getMemberSignals(ctx.supabase, ctx.userId)]);
  if (!event || event.communityId !== ctx.communityId) notFound();

  const goingCount = await getGoingCount(ctx.supabase, event.id);
  const feedShape = {
    id: event.id,
    type: event.type,
    title: event.title,
    startAt: event.startAt,
    maxPeople: event.maxPeople,
    locationType: event.locationType,
    zone: event.zone,
    hostId: event.hostId,
    hostDisplayName: null,
    goingCount,
    tags: event.tags,
  };
  const { breakdown } = scoreEvent(feedShape, signals, ctx.communityTimeZone);
  const [mainReason, ...otherReasons] = reasonCandidates(feedShape, breakdown);
  const planPath = `/c/${slug}/events/${event.id}`;

  return (
    <>
      <BackBar href={planPath} />
      <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
        <header className="space-y-1.5">
          <p className="text-caption text-text-tertiary">por qué te lo mostramos</p>
          <h1 className="text-title-detail lowercase">{event.title}</h1>
        </header>

        <Card className="space-y-2">
          <p className="text-secondary text-text-secondary">la razón principal</p>
          <p className="text-text-primary">{mainReason}</p>
          {otherReasons.length > 0 ? (
            <>
              <p className="pt-2 text-secondary text-text-secondary">y también</p>
              <ul className="list-disc space-y-1 pl-5 text-text-primary">
                {otherReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </>
          ) : null}
        </Card>

        <Card className="space-y-2">
          <p className="text-secondary text-text-secondary">lo que usamos de tu perfil</p>
          <p className="text-text-primary">intereses: {listOrNothing(signals.interests)}</p>
          <p className="text-text-primary">zonas: {listOrNothing(signals.zones)}</p>
          <p className="text-text-primary">
            disponibilidad: {listOrNothing(Object.entries(signals.availability).filter(([, free]) => free).map(([slot]) => slot))}
          </p>
          <p className="text-secondary text-text-secondary">no usamos puntajes ni porcentajes: ordenamos con estas señales y con cuánto se anotó la gente.</p>
          <ButtonLink href="/profile" variant="secondary" size="md" className="mt-1 w-full">
            cambiar mi perfil
          </ButtonLink>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <form action={lessOfTypeAction}>
            <input type="hidden" name="event_type" value={event.type} />
            <input type="hidden" name="redirect_to" value={`/c/${slug}`} />
            <PendingSubmit className={buttonClassName("secondary", "md", "w-full")}>menos de esto</PendingSubmit>
          </form>
          <form action={hideFromFeedAction}>
            <input type="hidden" name="kind" value="event" />
            <input type="hidden" name="target_id" value={event.id} />
            <input type="hidden" name="redirect_to" value={`/c/${slug}`} />
            <PendingSubmit className={buttonClassName("secondary", "md", "w-full")}>no me interesa</PendingSubmit>
          </form>
        </div>
      </main>
    </>
  );
}
