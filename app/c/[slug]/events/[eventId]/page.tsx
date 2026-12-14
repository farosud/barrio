import { getUnreadCount } from "@/lib/notifications/inbox-service";
import { getPendingApprovalCount } from "@/lib/approvals/pending-count";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Chip } from "@/components/ui/chip";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { AnnouncementForm } from "@/components/events/announcement-form";
import { LiveGoingCount } from "@/components/events/live-going-count";
import { RsvpButtons } from "@/components/events/rsvp-buttons";
import { getEventDetail, isEventCohost } from "@/lib/events/service";
import { getCoverSignedUrl } from "@/lib/events/cover-url";
import { EVENT_TYPE_LABELS, LOCATION_TYPE_LABELS, REPORT_REASONS } from "@/lib/events/labels";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { cancelPlanFormAction } from "@/lib/events/actions";
import { reportEventAction, reportUserAction } from "@/lib/events/reports";
import { isCheckinWindowOpen } from "@/lib/checkin/window";
import { isHelpButtonEnabled } from "@/lib/safety/help-flag";
import { getApprovalStatus } from "@/lib/approvals/service";
import { getMemberSignals } from "@/lib/feed/service";
import { pickReason, scoreEvent } from "@/lib/feed/ranking";
import { getGoingCount, getMyRsvp } from "@/lib/rsvp/service";
import { canAnnounce, canSubmitFeedback, canViewFeedbackAggregate } from "@/lib/policy";
import { feedbackNotReadyMessage } from "@/lib/feedback/aggregate";
import { getEventAttendees, getFeedbackAggregate, hasSubmittedFeedback } from "@/lib/feedback/service";
import { isFeedbackWindowOpen } from "@/lib/feedback/window";
import { getMyScoutInvite, getScoutInviteSummary } from "@/lib/scout/service";
import { googleCalendarUrl } from "@/lib/calendar/links";
import { eventToCalendarInput, locationLabelForCalendar } from "@/lib/calendar/service";
import { BlockConfirm } from "@/components/safety/block-confirm";
import { getAnnouncementsRemaining, listEventAnnouncements } from "@/lib/announcements/service";
import { announcementClosedReason } from "@/lib/announcements/validation";
import { formatNoticeAge } from "@/lib/notifications/inbox";
import { formatDay, formatClock } from "@/lib/time/zone";
import { SubmitButton } from "@/components/ui/submit-button";
import { isUuid } from "@/lib/events/ids";
import { hideFromFeedAction } from "@/lib/feed/hide-actions";
import { lessOfTypeAction } from "@/lib/feed/less-actions";
import { PendingSubmit } from "@/components/ui/pending-submit";
import { CohostsSection } from "@/components/events/cohosts-section";
import { getHostSummary } from "@/lib/events/host-summary";
import { SeriesSection } from "@/components/events/series-section";
import { listSeriesDates } from "@/lib/events/series";
import { listCohosts, searchCohostCandidates } from "@/lib/events/cohosts";
import { LocalTimeHint } from "@/components/ui/local-time-hint";
import { answerGoingConfirmationFormAction, claimWaitlistOfferFormAction } from "@/lib/waitlist/actions";
import { getMyGoingConfirmationPrompt, getMyWaitlistOffer, syncEventWaitlist } from "@/lib/waitlist/service";
import { BackBar } from "@/components/ui/page-header";

// Reads the member's session, community and event per request - never prerendered.
export const instant = false;

type EventDetailPageProps = {
  params: Promise<{ slug: string; eventId: string }>;
  searchParams: Promise<{
    reported?: string;
    reported_user?: string;
    blocked?: string;
    cancelled?: string;
    error?: string;
    hidden?: string;
    cohost?: string;
    cohost_q?: string;
    claimed?: string;
    answered?: string;
    series_cancelled?: string;
    series_skipped?: string;
  }>;
};

/** "quién va" (ticket 014): get_event_attendees() only returns rows to a caller with their own "going" RSVP (see that function's comment) - same gate feedback's see-again picker already uses. */
function canSeeAttendeeList(myRsvp: string | null): boolean {
  return myRsvp === "going";
}

/** A plan that's already rejected or cancelled can no longer be edited or cancelled (ticket 013). */
const EDITABLE_STATUSES = new Set(["pending_approval", "published"]);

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
  if (!isUuid(eventId)) notFound();
  const {
    reported,
    reported_user: reportedUser,
    blocked,
    cancelled,
    error,
    hidden,
    cohost: cohostOutcome,
    cohost_q: cohostQ,
    claimed,
    answered,
    series_cancelled: seriesCancelled,
    series_skipped: seriesSkipped,
  } = await searchParams;
  const ctx = await requireCommunityMember(slug);
  const cohostQuery = (cohostQ ?? "").slice(0, 60);

  // Everything the page shows is started now and awaited once. Reads that need the plan are chained on its
  // promise, so the page waits for the longest chain (about three requests) instead of for every request in
  // turn (it used to be eleven in a row). Same data, same rules, only the order of asking changed.
  //
  // P0G-14: a cheap, best-effort freshness check for this one plan's waitlist offers - the hourly cron
  // (run_waitlist_cron) stays the source of truth; see lib/waitlist/service.ts's syncEventWaitlist(). It does
  // nothing for a plan that is not published and never throws; the reads it can change wait for it.
  const waitlistSynced = syncEventWaitlist(ctx.supabase, eventId);
  const eventRequest = getEventDetail(ctx.supabase, eventId, ctx.userId);
  void getPendingApprovalCount(); // the tab bar's dot on "vos": also asked for now
  void getUnreadCount(); // the tab bar reads the same cached value; ask for it now instead of when it renders

  const goingCountRequest = waitlistSynced.then(() => getGoingCount(ctx.supabase, eventId));
  const myRsvpRequest = waitlistSynced.then(() => getMyRsvp(ctx.supabase, eventId, ctx.userId));
  const memberSignalsRequest = getMemberSignals(ctx.supabase, ctx.userId);
  const feedbackSubmittedRequest = hasSubmittedFeedback(ctx.supabase, eventId, ctx.userId);
  const managesEventRequest = Promise.resolve(ctx.supabase.rpc("manages_event", { event_id: eventId, user_id: ctx.userId }));
  // "avisar a los invitados" (ticket 025). The list is a plain RLS read: it comes back empty for anyone who is
  // neither a going/maybe guest nor someone who manages the plan, and never includes an author the reader has a
  // block with. The compose form is only for host, co-hosts, organizers and admins (lib/policy's canAnnounce) on a
  // published plan that has not ended - post_event_announcement() re-checks all of it.
  const announcementsRequest = listEventAnnouncements(ctx.supabase, eventId);
  const isCohostRequest = isEventCohost(ctx.supabase, eventId, ctx.userId);
  const cohostsRequest = listCohosts(ctx.supabase, eventId);

  const approvalRequest = eventRequest.then((plan) =>
    plan && plan.hostId === ctx.userId && plan.status !== "published" ? getApprovalStatus(ctx.supabase, plan.id) : null,
  );
  const scoutSummaryRequest = eventRequest.then((plan) =>
    plan && plan.hostId === ctx.userId && plan.audience === "scout" ? getScoutInviteSummary(ctx.supabase, plan.id) : null,
  );
  const myScoutInviteRequest = eventRequest.then((plan) =>
    plan && plan.hostId !== ctx.userId && plan.audience === "scout" ? getMyScoutInvite(ctx.supabase, plan.id, ctx.userId) : null,
  );
  const waitlistOfferRequest = Promise.all([eventRequest, myRsvpRequest]).then(([plan, rsvp]) =>
    plan?.status === "published" && rsvp === "waitlist" ? getMyWaitlistOffer(ctx.supabase, plan.id, ctx.userId) : null,
  );
  const goingPromptRequest = Promise.all([eventRequest, myRsvpRequest]).then(([plan, rsvp]) =>
    plan?.status === "published" && rsvp === "going" ? getMyGoingConfirmationPrompt(ctx.supabase, plan.id, ctx.userId) : null,
  );
  // "quién va" (ticket 014): block/report entry points on the attendee list, not just the host line. Reuses
  // ticket 009's attendee RPC (already excludes blocked people and self), gated the same way its only existing
  // caller (the feedback form's see-again picker) is.
  const attendeesRequest = myRsvpRequest.then((rsvp) => (canSeeAttendeeList(rsvp) ? getEventAttendees(ctx.supabase, eventId) : []));
  const feedbackAggregateRequest = managesEventRequest.then((result) =>
    canViewFeedbackAggregate({ managesEvent: Boolean(result.data) }) ? getFeedbackAggregate(ctx.supabase, eventId) : null,
  );
  const announcementsRemainingRequest = Promise.all([eventRequest, isCohostRequest]).then(([plan, cohost]) =>
    plan &&
    canAnnounce({ role: ctx.role, isHost: plan.hostId === ctx.userId, isCohost: plan.hostId === ctx.userId ? false : cohost }) &&
    announcementClosedReason({ status: plan.status, startAt: plan.startAt, endAt: plan.endAt }) === null
      ? getAnnouncementsRemaining(ctx.supabase, plan.id)
      : 0,
  );
  // "editar plan" / "cancelar plan" (ticket 013): host, co-hosts, organizers and admins - manages_event() is the
  // exact same set lib/policy's canManageEvent() mirrors, so there's no need to re-derive it here.
  const hostSummaryRequest = Promise.all([eventRequest, managesEventRequest]).then(([plan, result]) =>
    plan && plan.status === "published" && Boolean(result.data) ? getHostSummary(ctx.supabase, plan.id) : null,
  );
  const seriesDatesRequest = eventRequest.then((plan) =>
    plan && plan.repeatGroupId ? listSeriesDates(ctx.supabase, ctx.communityId, plan.repeatGroupId) : [],
  );
  const cohostCandidatesRequest = Promise.all([eventRequest, managesEventRequest]).then(([plan, result]) =>
    plan && Boolean(result.data) && EDITABLE_STATUSES.has(plan.status) && cohostQuery.trim().length >= 2
      ? searchCohostCandidates(ctx.supabase, plan.id, cohostQuery)
      : [],
  );

  const [
    event,
    approval,
    goingCount,
    myRsvp,
    memberSignals,
    scoutSummary,
    myScoutInvite,
    submittedFeedback,
    managesEventResult,
    myWaitlistOffer,
    myGoingConfirmationPrompt,
    attendees,
    feedbackAggregate,
    announcements,
    cohostRow,
    announcementsRemaining,
    cohosts,
    cohostCandidates,
    seriesDates,
    hostSummary,
  ] = await Promise.all([
    eventRequest,
    approvalRequest,
    goingCountRequest,
    myRsvpRequest,
    memberSignalsRequest,
    scoutSummaryRequest,
    myScoutInviteRequest,
    feedbackSubmittedRequest,
    managesEventRequest,
    waitlistOfferRequest,
    goingPromptRequest,
    attendeesRequest,
    feedbackAggregateRequest,
    announcementsRequest,
    isCohostRequest,
    announcementsRemainingRequest,
    cohostsRequest,
    cohostCandidatesRequest,
    seriesDatesRequest,
    hostSummaryRequest,
  ]);

  if (!event || event.communityId !== ctx.communityId) {
    notFound();
  }

  const isHost = event.hostId === ctx.userId;
  const isScouted = event.audience === "scout";
  const isCohost = isHost ? false : cohostRow;
  const feedbackAlreadySubmitted = event.status === "published" ? submittedFeedback : false;
  const feedbackWindowOpen = isFeedbackWindowOpen({ startAt: event.startAt, endAt: event.endAt });
  const canLeaveFeedback = canSubmitFeedback({ rsvpStatus: myRsvp, alreadySubmitted: feedbackAlreadySubmitted, windowOpen: feedbackWindowOpen });
  const canEditOrCancel = Boolean(managesEventResult.data) && EDITABLE_STATUSES.has(event.status);
  const canSendAnnouncement =
    canAnnounce({ role: ctx.role, isHost, isCohost }) &&
    announcementClosedReason({ status: event.status, startAt: event.startAt, endAt: event.endAt }) === null;
  // Host and co-hosts see a summary of their guests instead of the member RSVP buttons and the
  const organizesThis = isHost || isCohost;
  const renderedAt = new Date();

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
  const coverUrl = await getCoverSignedUrl(ctx.supabase, event.coverUrl);

  return (
    <div className="flex flex-1 flex-col">
      <BackBar href={`/c/${slug}`} />
      <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed URL from a private bucket, nothing for next/image to optimize
          <img src={coverUrl} alt="" className="aspect-[16/9] w-full rounded-2xl object-cover" />
        ) : null}
        <header className="space-y-1">
          <h1 className="text-title-2 lowercase">{event.title}</h1>
          <p className="text-text-muted">
            {formatDay(startDate, ctx.communityTimeZone, { weekday: "long", day: "numeric", month: "long" })} ·{" "}
            {formatClock(startDate, ctx.communityTimeZone)}
          </p>
          {/* P0G-11: a hard-deleted host (or one still inside the pending-deletion window) falls back here - spec 3.1's "host que ya no está en barrio" edge case. */}
          <p className="text-sm text-text-muted">organiza {isHost ? "vos" : (event.hostDisplayName ?? "alguien que ya no está en barrio")}</p>
          <LocalTimeHint startAt={event.startAt} communityTimeZone={ctx.communityTimeZone} />
        </header>

        <div className="flex flex-wrap gap-2">
          {event.locationType !== "in_person" ? <Badge tone="accent">{LOCATION_TYPE_LABELS[event.locationType]}</Badge> : null}
          <Badge>{EVENT_TYPE_LABELS[event.type]}</Badge>
          <Badge>
            <LiveGoingCount eventId={event.id} serverCount={goingCount} /> de {event.maxPeople}
          </Badge>
          {event.status !== "published" ? <Badge tone="warning">{STATUS_LABELS[event.status] ?? event.status}</Badge> : null}
        </div>

        {event.description ? <p className="text-text-primary">{event.description}</p> : null}

        <SeriesSection
          slug={slug}
          eventId={event.id}
          timeZone={ctx.communityTimeZone}
          dates={seriesDates}
          canManage={Boolean(managesEventResult.data)}
          now={renderedAt}
        />

        {myScoutInvite ? (
          <Card className="space-y-1">
            <p className="text-sm text-highlight">te invitamos a este plan</p>
            <p className="text-text-primary">{myScoutInvite.reason}</p>
          </Card>
        ) : organizesThis ? null : (
          <Card className="space-y-2">
            <p className="text-sm text-highlight">por qué te recomendamos este plan</p>
            <p className="text-text-primary">{reason}</p>
          </Card>
        )}

        {hostSummary ? (
          <Card className="space-y-2" data-testid="host-summary">
            <p className="text-sm font-semibold">tu plan en números</p>
            <p className="text-text-primary">
              {hostSummary.going} de {event.maxPeople} van · {hostSummary.maybe} quizás · {hostSummary.waitlist} en espera
            </p>
            {hostSummary.guestNames.length > 0 ? (
              <p className="text-sm text-text-muted">van: {hostSummary.guestNames.join(", ")}</p>
            ) : (
              <p className="text-sm text-text-muted">todavía no se anotó nadie.</p>
            )}
            <div className="flex flex-wrap gap-4 text-sm">
              <Link href={`/c/${slug}/events/${event.id}/check-in`} className="text-highlight underline">
                check-in y lista de invitados →
              </Link>
              {canSendAnnouncement ? (
                <a href="#avisos" className="text-highlight underline">
                  mandar un aviso →
                </a>
              ) : null}
            </div>
          </Card>
        ) : null}

        {isHost && scoutSummary ? (
          <Card className="space-y-1">
            <p className="text-sm font-semibold">scout: a quién le llegó</p>
            <p className="text-text-primary">
              invitamos a {scoutSummary.invited} personas · {scoutSummary.going} van · {scoutSummary.declined} no van
            </p>
          </Card>
        ) : null}

        {event.status === "published" && !organizesThis ? (
          <RsvpButtons
            // P0G-14: a claim/answer form redirects back to this same,
            // still-published page with a freshly-computed myRsvp - without
            // a key tied to it, this client component's own useState would
            // keep showing whatever status it last rendered (React does not
            // re-run useState's initializer just because a prop changed).
            key={myRsvp ?? "none"}
            eventId={event.id}
            initialStatus={myRsvp}
            maxPeople={event.maxPeople}
            initialGoingCount={goingCount}
            emailVerified={ctx.emailVerified}
          />
        ) : null}

        {/* P0G-14: "se liberó un lugar" - a 6h claim window for the next waitlisted member. */}
        {myWaitlistOffer ? (
          <Card className="space-y-2" data-testid="waitlist-offer">
            <p className="text-sm font-semibold">se liberó un lugar en este plan</p>
            <p className="text-text-muted">
              tenés hasta las {formatClock(new Date(myWaitlistOffer.expiresAt), ctx.communityTimeZone)} del{" "}
              {formatDay(new Date(myWaitlistOffer.expiresAt), ctx.communityTimeZone, { day: "numeric", month: "long" })} para decirnos. si no
              contestás, pasa a la próxima persona en espera.
            </p>
            <form action={claimWaitlistOfferFormAction}>
              <input type="hidden" name="offer_id" value={myWaitlistOffer.id} />
              <input type="hidden" name="event_id" value={event.id} />
              <input type="hidden" name="slug" value={slug} />
              <SubmitButton className="w-full">lo quiero</SubmitButton>
            </form>
          </Card>
        ) : null}

        {/* P0G-14: "¿seguís yendo?" - only ever shown when the plan has a waitlist. */}
        {myGoingConfirmationPrompt ? (
          <Card className="space-y-2" data-testid="going-confirmation-prompt">
            <p className="text-sm font-semibold">¿seguís yendo a este plan?</p>
            <p className="text-text-muted">
              hay gente en espera. contestá antes de las{" "}
              {formatClock(new Date(myGoingConfirmationPrompt.expiresAt), ctx.communityTimeZone)} o le damos tu lugar a la próxima persona.
            </p>
            <div className="flex gap-2">
              <form action={answerGoingConfirmationFormAction} className="flex-1">
                <input type="hidden" name="prompt_id" value={myGoingConfirmationPrompt.id} />
                <input type="hidden" name="event_id" value={event.id} />
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="answer" value="yes" />
                <SubmitButton className="w-full">sí, sigo yendo</SubmitButton>
              </form>
              <form action={answerGoingConfirmationFormAction} className="flex-1">
                <input type="hidden" name="prompt_id" value={myGoingConfirmationPrompt.id} />
                <input type="hidden" name="event_id" value={event.id} />
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="answer" value="no" />
                <SubmitButton variant="secondary" className="w-full">
                  no, bajo mi lugar
                </SubmitButton>
              </form>
            </div>
          </Card>
        ) : null}

        {event.status === "published" && myRsvp === "going" ? (
          <Link href={`/c/${slug}/events/${event.id}/ticket`}>
            <Card className="space-y-1">
              <p className="text-sm font-semibold">mi entrada</p>
              <p className="text-highlight">ver mi código para el check-in →</p>
            </Card>
          </Link>
        ) : null}

        {isHelpButtonEnabled() &&
        event.status === "published" &&
        myRsvp === "going" &&
        event.locationType !== "online" &&
        isCheckinWindowOpen({ startAt: event.startAt, endAt: event.endAt }) ? (
          <Link href={`/c/${slug}/events/${event.id}/ayuda`} data-testid="help-button">
            <Card className="space-y-1 border border-warning/40">
              <p className="text-sm font-semibold">necesito ayuda</p>
              <p className="text-warning">911 y aviso a quienes organizan →</p>
            </Card>
          </Link>
        ) : null}

        {announcements.length > 0 || canSendAnnouncement ? (
          <Card id="avisos" className="space-y-3" data-testid="announcements">
            <p className="text-sm font-semibold">avisos de quien organiza</p>
            {announcements.length > 0 ? (
              <ul className="space-y-3">
                {announcements.map((announcement) => (
                  <li key={announcement.id} data-testid="announcement" className="space-y-1">
                    <p className="text-xs text-text-muted">
                      {announcement.authorName} · {formatNoticeAge(announcement.createdAt, renderedAt)}
                    </p>
                    {/* Member text: plain text only (React escapes it), line breaks kept by CSS. */}
                    <p className="break-words whitespace-pre-wrap text-text-primary">{announcement.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-muted">todavía no hay avisos para este plan.</p>
            )}
            {canSendAnnouncement ? (
              <details className="rounded-2xl border border-white/10 p-4">
                <summary className="cursor-pointer text-sm text-highlight">avisar a los invitados</summary>
                <div className="mt-3">
                  <AnnouncementForm communitySlug={slug} eventId={event.id} initialRemaining={announcementsRemaining} />
                </div>
              </details>
            ) : null}
          </Card>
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
              <p className="text-text-muted">{feedbackNotReadyMessage({ startAt: event.startAt, endAt: event.endAt }, ctx.communityTimeZone, renderedAt)}</p>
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

        {event.accessibilityNotes ? (
          <Card className="space-y-2">
            <p className="text-sm font-semibold">accesibilidad</p>
            <p className="whitespace-pre-line text-text-primary">{event.accessibilityNotes}</p>
          </Card>
        ) : null}

        {event.whatsappUrl ? (
          <Card className="space-y-2">
            <p className="text-sm font-semibold">grupo de WhatsApp</p>
            <a href={event.whatsappUrl} rel="noopener noreferrer" className="break-all text-highlight underline">
              {event.whatsappUrl}
            </a>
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
        {error && !["cancel_denied", "cancel_failed", "offer_failed", "prompt_failed"].includes(error) ? (
          <FormNotice message="no pudimos completar esa acción. probá de nuevo." />
        ) : null}

        {cancelled ? <FormNotice message="cancelaste el plan." /> : null}
        {seriesCancelled ? (
          <FormNotice
            message={`cancelaste ${seriesCancelled} ${seriesCancelled === "1" ? "fecha" : "fechas"} de la serie.${seriesSkipped ? ` ${seriesSkipped} no las pudimos cancelar: no tenés permiso en esas fechas.` : ""}`}
          />
        ) : null}
        {error === "cancel_denied" ? <FormError message="no podés cancelar este plan." /> : null}
        {error === "cancel_failed" ? <FormError message="no pudimos cancelar el plan. probá de nuevo." /> : null}

        {claimed ? <FormNotice message="listo, confirmamos tu lugar." /> : null}
        {error === "offer_failed" ? <FormError message="no pudimos confirmar tu lugar. puede que ya haya expirado - fijate si tenés uno nuevo." /> : null}
        {answered === "yes" ? <FormNotice message="gracias, te esperamos." /> : null}
        {answered === "no" ? <FormNotice message="listo, bajaste tu lugar. le avisamos a la próxima persona en espera." /> : null}
        {error === "prompt_failed" ? <FormError message="no pudimos guardar tu respuesta. probá de nuevo." /> : null}

        <CohostsSection
          slug={slug}
          eventId={event.id}
          viewerId={ctx.userId}
          canManage={canEditOrCancel}
          cohosts={cohosts}
          query={cohostQuery}
          candidates={cohostCandidates}
          outcome={cohostOutcome}
        />

        {canEditOrCancel ? (
          <div className="space-y-3">
            <Link href={`/c/${slug}/events/${event.id}/edit`}>
              <Button variant="secondary" className="w-full">
                editar plan
              </Button>
            </Link>

            <details className="rounded-2xl border border-white/10 p-4">
              <summary className="cursor-pointer text-sm text-warning">cancelar plan</summary>
              <form action={cancelPlanFormAction} className="mt-3 space-y-3">
                <input type="hidden" name="event_id" value={event.id} />
                <input type="hidden" name="slug" value={slug} />
                <p className="text-sm text-text-muted">
                  esto cancela el plan para todos.{" "}
                  {goingCount > 0 ? `ya hay ${goingCount} ${goingCount === 1 ? "persona anotada" : "personas anotadas"} - les avisamos.` : ""}
                </p>
                <textarea
                  name="note"
                  placeholder="nota para quienes se anotaron (opcional)"
                  className="w-full rounded-xl border border-white/10 bg-bg-sheet px-4 py-3 text-text-primary placeholder:text-text-muted/60"
                />
                <SubmitButton variant="secondary" className="w-full">
                  sí, cancelar plan
                </SubmitButton>
              </form>
            </details>
          </div>
        ) : null}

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
            <SubmitButton variant="secondary" className="w-full">
              enviar reporte
            </SubmitButton>
          </form>
        </details>

        {/* "report a person" and "block" (mockup 17, ticket 010) - targets whoever organizes this plan. */}
        {!isHost ? (
          <div className="flex flex-wrap gap-4 text-sm">
            {hidden === "less" ? (
              <FormNotice message="listo, vas a ver menos planes así en tu feed. lo podés deshacer en tu perfil > ocultos." />
            ) : hidden ? (
              <FormNotice message="listo, no lo vas a ver más en tu feed. lo podés deshacer en tu perfil > ocultos." />
            ) : null}
            <form action={hideFromFeedAction}>
              <input type="hidden" name="kind" value="event" />
              <input type="hidden" name="target_id" value={event.id} />
              <input type="hidden" name="redirect_to" value={`/c/${slug}/events/${event.id}`} />
              <PendingSubmit className="text-text-muted underline">no me interesa</PendingSubmit>
            </form>
            <form action={hideFromFeedAction}>
              <input type="hidden" name="kind" value="host" />
              <input type="hidden" name="target_id" value={event.hostId} />
              <input type="hidden" name="redirect_to" value={`/c/${slug}/events/${event.id}`} />
              <PendingSubmit className="text-text-muted underline">ocultar planes de quien organiza</PendingSubmit>
            </form>
            <form action={lessOfTypeAction}>
              <input type="hidden" name="event_type" value={event.type} />
              <input type="hidden" name="redirect_to" value={`/c/${slug}/events/${event.id}`} />
              <PendingSubmit className="text-text-muted underline">menos de esto</PendingSubmit>
            </form>
          </div>
        ) : null}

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
              <SubmitButton variant="secondary" className="w-full">
                reportar a quien organiza
              </SubmitButton>
            </form>
          </details>
        ) : null}

        {/* ticket 014: a confirmation step before blocking - no longer a one-click form. */}
        {!isHost ? (
          <BlockConfirm userId={event.hostId} redirectTo={`/c/${slug}/events/${event.id}`} label="a quien organiza" />
        ) : null}

        {/* "quién va" (ticket 014): bloquear/reportar on any attendee, not just the host. */}
        {attendees.length > 0 ? (
          <Card className="space-y-3">
            <p className="text-sm font-semibold">quién va</p>
            <div className="flex flex-col gap-2">
              {attendees.map((attendee) => (
                <Card key={attendee.userId} className="flex items-center justify-between gap-3 p-3">
                  <Link href={`/c/${slug}/members/${attendee.userId}`} className="text-sm font-semibold text-text-primary underline">
                    {attendee.firstName || "sin nombre"}
                  </Link>
                </Card>
              ))}
            </div>
            <p className="text-xs text-text-muted">
              tocá un nombre para reportarlo o bloquearlo.
            </p>
          </Card>
        ) : null}
      </main>

      <MemberTabBar communitySlug={slug} />
    </div>
  );
}
