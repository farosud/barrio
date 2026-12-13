import Link from "next/link";
import { notFound } from "next/navigation";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { BottomTabBar } from "@/components/ui/bottom-tab-bar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { FormNotice } from "@/components/ui/form-message";
import { RsvpButtons } from "@/components/events/rsvp-buttons";
import { getMemberCommunities } from "@/lib/communities/service";
import { getEventDetail } from "@/lib/events/service";
import { EVENT_TYPE_LABELS, LOCATION_TYPE_LABELS, REPORT_REASONS } from "@/lib/events/labels";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { reportEventAction, reportUserAction } from "@/lib/events/reports";
import { cancelEventAction, rescheduleEventAction } from "@/lib/events/manage-actions";
import { getApprovalStatus } from "@/lib/approvals/service";
import { getMemberSignals } from "@/lib/feed/service";
import { pickReason, scoreEvent } from "@/lib/feed/ranking";
import { getGoingCount, getMyRsvp } from "@/lib/rsvp/service";
import { canSubmitFeedback, canViewFeedbackAggregate } from "@/lib/policy";
import { FEEDBACK_NOT_READY_MESSAGE } from "@/lib/feedback/aggregate";
import { getFeedbackAggregate, hasSubmittedFeedback } from "@/lib/feedback/service";
import { isFeedbackWindowOpen } from "@/lib/feedback/window";
import { getMyScoutInvite, getScoutInviteSummary } from "@/lib/scout/service";
import { googleCalendarUrl } from "@/lib/calendar/links";
import { eventToCalendarInput, locationLabelForCalendar } from "@/lib/calendar/service";
import { blockUserAction } from "@/lib/safety/blocks";

// Reads the member's session, community and event per request - never prerendered.
export const instant = false;

type EventDetailPageProps = {
  params: Promise<{ slug: string; eventId: string }>;
  searchParams: Promise<{
    reported?: string;
    reported_user?: string;
    blocked?: string;
    cancelled?: string;
    rescheduled?: string;
    error?: string;
  }>;
};

const STATUS_LABELS: Record<string, string> = {
  pending_approval: "pendiente de aprobación",
  published: "publicado",
  rejected: "rechazado",
  cancelled: "cancelado",
};

const APPROVAL_NOTE_LABELS: Record<string, string> = {
  pending: "todavía no lo revisaron.",
  changes_requested: "te pidieron cambios:",
  approved: "aprobado.",
  rejected: "rechazado:",
};

/**
 * Ticket 006's event detail (mockup 05), without RSVP actions - those are
 * ticket 008. The online link and exact address only appear when
 * lib/events/service.ts's getEventDetail() already decided the caller may
 * read them (RLS for online_url, app-layer masking for address); this page
 * never has to re-check who's allowed to see what.
 */
export default async function EventDetailPage({ params, searchParams }: EventDetailPageProps) {
  const { slug, eventId } = await params;
  const { reported, reported_user: reportedUser, blocked, cancelled, rescheduled, error } = await searchParams;
  const ctx = await requireCommunityMember(slug);
  const [communities, event] = await Promise.all([
    getMemberCommunities(ctx.supabase),
    getEventDetail(ctx.supabase, eventId),
  ]);

  if (!event || event.communityId !== ctx.communityId) {
    notFound();
  }

  const isHost = event.hostId === ctx.userId;
  const approval = isHost && event.status !== "published" ? await getApprovalStatus(ctx.supabase, event.id) : null;
  const isScouted = event.audience === "scout";

  const [goingCount, myRsvp, memberSignals, scoutSummary, myScoutInvite] = await Promise.all([
    getGoingCount(ctx.supabase, event.id),
    getMyRsvp(ctx.supabase, event.id, ctx.userId),
    getMemberSignals(ctx.supabase, ctx.userId),
    isHost && isScouted ? getScoutInviteSummary(ctx.supabase, event.id) : Promise.resolve(null),
    !isHost && isScouted ? getMyScoutInvite(ctx.supabase, event.id, ctx.userId) : Promise.resolve(null),
  ]);

  const [feedbackAlreadySubmitted, managesEventResult] = await Promise.all([
    event.status === "published" ? hasSubmittedFeedback(ctx.supabase, event.id, ctx.userId) : Promise.resolve(false),
    ctx.supabase.rpc("manages_event", { event_id: event.id, user_id: ctx.userId }),
  ]);
  const feedbackWindowOpen = isFeedbackWindowOpen({ startAt: event.startAt, endAt: event.endAt });
  const canLeaveFeedback = canSubmitFeedback({ rsvpStatus: myRsvp, alreadySubmitted: feedbackAlreadySubmitted, windowOpen: feedbackWindowOpen });

  const feedbackAggregate = canViewFeedbackAggregate({ managesEvent: Boolean(managesEventResult.data) })
    ? await getFeedbackAggregate(ctx.supabase, event.id)
    : null;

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
  const { breakdown } = scoreEvent(feedShape, memberSignals, ctx.communityTimeZone);
  const reason = pickReason(feedShape, breakdown);

  const startDate = new Date(event.startAt);

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <main className="flex-1 space-y-4 px-5 pt-2 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">{EVENT_TYPE_LABELS[event.type]}</p>
          <h1 className="text-2xl font-semibold tracking-tight lowercase">{event.title}</h1>
          <p className="text-text-muted">
            {startDate.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })} ·{" "}
            {startDate.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          {event.locationType !== "in_person" ? <Chip selected>{LOCATION_TYPE_LABELS[event.locationType]}</Chip> : null}
          <Chip>
            {goingCount} de {event.maxPeople}
          </Chip>
          {event.status !== "published" ? <Chip>{STATUS_LABELS[event.status] ?? event.status}</Chip> : null}
        </div>

        {event.description ? <p className="text-text-primary">{event.description}</p> : null}

        {myScoutInvite ? (
          <Card className="space-y-1">
            <p className="text-sm text-highlight">te invitamos a este plan</p>
            <p className="text-text-primary">{myScoutInvite.reason}</p>
          </Card>
        ) : (
          <Card className="space-y-2">
            <p className="text-sm text-highlight">por qué te recomendamos este plan</p>
            <p className="text-text-primary">{reason}</p>
          </Card>
        )}

        {isHost && scoutSummary ? (
          <Card className="space-y-1">
            <p className="text-sm font-semibold">scout: a quién le llegó</p>
            <p className="text-text-primary">
              invitamos a {scoutSummary.invited} personas · {scoutSummary.going} van · {scoutSummary.declined} no van
            </p>
          </Card>
        ) : null}

        {event.status === "published" ? (
          <RsvpButtons
            eventId={event.id}
            initialStatus={myRsvp}
            maxPeople={event.maxPeople}
            initialGoingCount={goingCount}
            emailVerified={ctx.emailVerified}
          />
        ) : null}

        {isHost && approval && approval.status !== "not_required" ? (
          <Card className="space-y-1">
            <p className="text-sm font-semibold">estado de tu propuesta</p>
            <p className="text-text-primary">{APPROVAL_NOTE_LABELS[approval.status] ?? approval.status}</p>
            {approval.reason ? <p className="text-text-muted">{approval.reason}</p> : null}
          </Card>
        ) : null}

        {canLeaveFeedback ? (
          <Link href={`/c/${slug}/events/${event.id}/feedback`}>
            <Card className="space-y-1">
              <p className="text-sm font-semibold">¿cómo estuvo?</p>
              <p className="text-highlight">dejá tu feedback →</p>
            </Card>
          </Link>
        ) : feedbackAlreadySubmitted ? (
          <Card className="space-y-1">
            <p className="text-text-muted">ya dejaste tu feedback para este plan.</p>
          </Card>
        ) : null}

        {feedbackAggregate ? (
          <Card className="space-y-2">
            <p className="text-sm font-semibold">feedback del plan</p>
            {feedbackAggregate.ready ? (
              <>
                <p className="text-text-primary">
                  {feedbackAggregate.responseCount} respuestas · plan {feedbackAggregate.avgRating?.toFixed(1)} / 5 · host{" "}
                  {feedbackAggregate.avgHostRating?.toFixed(1)} / 5
                </p>
                {Object.keys(feedbackAggregate.tagCounts).length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(feedbackAggregate.tagCounts).map(([tag, count]) => (
                      <Chip key={tag}>
                        {tag} · {count}
                      </Chip>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-text-muted">{FEEDBACK_NOT_READY_MESSAGE}</p>
            )}
          </Card>
        ) : null}

        <Card className="space-y-2">
          <p className="text-sm font-semibold">lugar</p>
          {event.locationType === "online" ? (
            <p className="text-text-primary">online</p>
          ) : event.address ? (
            <p className="text-text-primary">{event.address}</p>
          ) : (
            <p className="text-text-muted">la dirección se muestra cuando confirmás que vas.</p>
          )}
          {event.zone ? <p className="text-xs text-text-muted">{event.zone}</p> : null}
        </Card>

        {event.locationType !== "in_person" ? (
          <Card className="space-y-2">
            <p className="text-sm font-semibold">link para {event.locationType === "hybrid" ? "sumarte online" : "conectarte"}</p>
            {event.onlineUrl ? (
              <a href={event.onlineUrl} className="break-all text-highlight underline">
                {event.onlineUrl}
              </a>
            ) : (
              <p className="text-text-muted">se muestra cuando te anotás con &quot;voy&quot;.</p>
            )}
          </Card>
        ) : null}

        {event.status === "published" ? (
          <Card className="space-y-2">
            <p className="text-sm font-semibold">sumalo a tu calendario</p>
            <div className="flex flex-wrap gap-2">
              <a
                href={googleCalendarUrl({
                  title: event.title,
                  description: event.description,
                  locationLabel: locationLabelForCalendar(event),
                  startAt: event.startAt,
                  endAt: eventToCalendarInput(event).endAt,
                })}
                target="_blank"
                rel="noreferrer"
              >
                <Chip>google calendar</Chip>
              </a>
              <a href={`/c/${slug}/events/${event.id}/calendar.ics`} download>
                <Chip>apple calendar / .ics</Chip>
              </a>
            </div>
          </Card>
        ) : null}

        {cancelled ? <FormNotice message="listo, cancelamos el plan y avisamos a quienes iban." /> : null}
        {rescheduled ? <FormNotice message="listo, avisamos a quienes van del cambio." /> : null}

        {Boolean(managesEventResult.data) && event.status === "published" ? (
          <details className="rounded-2xl border border-white/10 p-4">
            <summary className="cursor-pointer text-sm text-text-muted">editar horario o lugar / cancelar</summary>
            <form action={rescheduleEventAction} className="mt-3 space-y-3">
              <input type="hidden" name="event_id" value={event.id} />
              <input type="hidden" name="slug" value={slug} />
              <label className="block space-y-1.5 text-sm text-text-muted">
                nuevo horario
                <input
                  type="datetime-local"
                  name="start_at"
                  className="h-12 w-full rounded-xl border border-white/10 bg-bg-sheet px-4 text-text-primary"
                />
              </label>
              {event.locationType !== "online" ? (
                <label className="block space-y-1.5 text-sm text-text-muted">
                  nueva dirección
                  <input
                    type="text"
                    name="address"
                    defaultValue={event.address ?? ""}
                    className="h-12 w-full rounded-xl border border-white/10 bg-bg-sheet px-4 text-text-primary"
                  />
                </label>
              ) : null}
              <Button type="submit" variant="secondary" className="w-full">
                guardar y avisar a quienes van
              </Button>
            </form>
            <form action={cancelEventAction} className="mt-3">
              <input type="hidden" name="event_id" value={event.id} />
              <input type="hidden" name="slug" value={slug} />
              <Button type="submit" variant="secondary" className="w-full">
                cancelar este plan
              </Button>
            </form>
          </details>
        ) : null}

        {event.sourceUrl ? (
          <p className="text-xs text-text-muted">
            importado de{" "}
            <a href={event.sourceUrl} className="underline">
              {event.sourceUrl}
            </a>
          </p>
        ) : null}

        {reported ? <FormNotice message="gracias, lo revisamos." /> : null}
        {reportedUser ? <FormNotice message="gracias, lo revisamos." /> : null}
        {blocked ? <FormNotice message="listo, bloqueada. no va a ver tus planes ni rsvps, y vos no vas a ver los suyos." /> : null}
        {error ? <FormNotice message="no pudimos completar esa acción. probá de nuevo." /> : null}

        <details className="rounded-2xl border border-white/10 p-4">
          <summary className="cursor-pointer text-sm text-text-muted">reportar este plan</summary>
          <form action={reportEventAction} className="mt-3 space-y-3">
            <input type="hidden" name="event_id" value={event.id} />
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="community_id" value={event.communityId} />
            <div className="flex flex-col gap-2">
              {REPORT_REASONS.map((r) => (
                <label key={r.value} className="flex items-center gap-2 text-sm text-text-primary">
                  <input type="radio" name="reason" value={r.value} required />
                  {r.label}
                </label>
              ))}
            </div>
            <textarea
              name="details"
              placeholder="contanos más (opcional)"
              className="w-full rounded-xl border border-white/10 bg-bg-sheet px-4 py-3 text-text-primary placeholder:text-text-muted/60"
            />
            <Button type="submit" variant="secondary" className="w-full">
              enviar reporte
            </Button>
          </form>
        </details>

        {/* "report a person" and "block" (mockup 17, ticket 010) - targets whoever organizes this plan. */}
        {!isHost ? (
          <details className="rounded-2xl border border-white/10 p-4">
            <summary className="cursor-pointer text-sm text-text-muted">reportar o bloquear a quien organiza</summary>
            <form action={reportUserAction} className="mt-3 space-y-3">
              <input type="hidden" name="target_user_id" value={event.hostId} />
              <input type="hidden" name="event_id" value={event.id} />
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="community_id" value={event.communityId} />
              <div className="flex flex-col gap-2">
                {REPORT_REASONS.map((r) => (
                  <label key={r.value} className="flex items-center gap-2 text-sm text-text-primary">
                    <input type="radio" name="reason" value={r.value} required />
                    {r.label}
                  </label>
                ))}
              </div>
              <textarea
                name="details"
                placeholder="contanos más (opcional)"
                className="w-full rounded-xl border border-white/10 bg-bg-sheet px-4 py-3 text-text-primary placeholder:text-text-muted/60"
              />
              <Button type="submit" variant="secondary" className="w-full">
                reportar a quien organiza
              </Button>
            </form>
            <form action={blockUserAction} className="mt-3">
              <input type="hidden" name="user_id" value={event.hostId} />
              <input type="hidden" name="redirect_to" value={`/c/${slug}/events/${event.id}`} />
              <Button type="submit" variant="secondary" className="w-full">
                bloquear a quien organiza
              </Button>
            </form>
          </details>
        ) : null}
      </main>

      <BottomTabBar communitySlug={slug} />
    </div>
  );
}
