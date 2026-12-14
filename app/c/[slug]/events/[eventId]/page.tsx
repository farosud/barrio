import { getUnreadCount } from "@/lib/notifications/inbox-service";
import { getPendingApprovalCount } from "@/lib/approvals/pending-count";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import { feedbackNotReadyMessage, sortedTagCounts } from "@/lib/feedback/aggregate";
import { getEventAttendees, getFeedbackAggregate, hasSubmittedFeedback } from "@/lib/feedback/service";
import { effectiveEndAt, isFeedbackWindowOpen } from "@/lib/feedback/window";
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
import { AnnounceJump } from "@/components/events/announce-jump";
import { CohostsSection } from "@/components/events/cohosts-section";
import { getHostSummary } from "@/lib/events/host-summary";
import { SeriesSection } from "@/components/events/series-section";
import { listSeriesDates } from "@/lib/events/series";
import { listCohosts, searchCohostCandidates } from "@/lib/events/cohosts";
import { LocalTimeHint } from "@/components/ui/local-time-hint";
import { answerGoingConfirmationFormAction, claimWaitlistOfferFormAction } from "@/lib/waitlist/actions";
import { getMyGoingConfirmationPrompt, getMyWaitlistOffer, syncEventWaitlist } from "@/lib/waitlist/service";
import { BackButton } from "@/components/ui/back-button";
import { Avatar, gradientFor, initialsOf } from "@/components/ui/avatar";
import { ActionSheet } from "@/components/ui/action-sheet";
import { SHEET_ROW_CLASS } from "@/components/ui/sheet-styles";
import { FrostedCard } from "@/components/ui/frosted-card";
import { buttonClassName } from "@/components/ui/button";
import { FIELD_CLASS } from "@/components/ui/field-styles";
import { heroCoverBackground } from "@/lib/events/cover-style";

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

  const tz = ctx.communityTimeZone;
  const eventPath = "/c/" + slug + "/events/" + event.id;
  const managesEvent = Boolean(managesEventResult.data);
  const hasAnswered = myRsvp === "going" || myRsvp === "maybe" || myRsvp === "waitlist";
  const hostName = isHost ? "vos" : (event.hostDisplayName ?? "alguien que ya no está en barrio");
  const whereLabel =
    event.locationType === "online" ? "online" : event.address ? event.address : (event.zone ?? "a confirmar");
  const shownAttendees = attendees.slice(0, 5);
  const attendeeNames = attendees.map((a) => a.firstName || "sin nombre");
  const attendeeSummary =
    attendees.length === 0
      ? null
      : attendees.length <= 2
        ? "van " + attendeeNames.join(" y ")
        : "van " + attendeeNames.slice(0, 2).join(", ") + " y " + (attendees.length - 2) + " más";

  // A plan that is over is not something to answer "voy" to - the page says so and the feedback row (when open) takes over.
  const planEnded = renderedAt.getTime() >= effectiveEndAt({ startAt: event.startAt, endAt: event.endAt }).getTime();
  const rsvp =
    event.status === "published" && !organizesThis && !planEnded ? (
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
    ) : null;

  return (
    <div className="flex flex-1 flex-col">
      {/* Mockup 05 hero: the uploaded cover, or a gradient per plan type; back and "⋯" float on top. */}
      <section
        data-testid="plan-hero"
        className="relative isolate flex min-h-[300px] flex-col justify-end overflow-hidden px-[22px] pt-[max(72px,calc(env(safe-area-inset-top)+64px))] pb-5"
        style={coverUrl ? undefined : { background: heroCoverBackground(event.type) }}
      >
        {coverUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived signed URL from a private bucket, nothing for next/image to optimize */}
            <img src={coverUrl} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-black/10 via-black/20 to-bg-base" />
          </>
        ) : null}
        <div className="absolute top-[max(12px,env(safe-area-inset-top))] right-[22px] left-[22px] flex items-center justify-between">
          <BackButton href={"/c/" + slug} />
          <ActionSheet title="más opciones" triggerClassName="bg-black/45 backdrop-blur">
            <div className="space-y-2">
              {event.status === "published" ? (
                <>
                  <a
                    className={SHEET_ROW_CLASS}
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
                    sumar a google calendar <span aria-hidden="true">↗</span>
                  </a>
                  <a className={SHEET_ROW_CLASS} href={eventPath + "/calendar.ics"} download>
                    sumar a apple calendar / .ics <span aria-hidden="true">↓</span>
                  </a>
                </>
              ) : null}

              {!isHost ? (
                <>
                  <form action={hideFromFeedAction}>
                    <input type="hidden" name="kind" value="event" />
                    <input type="hidden" name="target_id" value={event.id} />
                    <input type="hidden" name="redirect_to" value={eventPath} />
                    <PendingSubmit className={SHEET_ROW_CLASS}>no me interesa</PendingSubmit>
                  </form>
                  <form action={lessOfTypeAction}>
                    <input type="hidden" name="event_type" value={event.type} />
                    <input type="hidden" name="redirect_to" value={eventPath} />
                    <PendingSubmit className={SHEET_ROW_CLASS}>menos de esto</PendingSubmit>
                  </form>
                  <form action={hideFromFeedAction}>
                    <input type="hidden" name="kind" value="host" />
                    <input type="hidden" name="target_id" value={event.hostId} />
                    <input type="hidden" name="redirect_to" value={eventPath} />
                    <PendingSubmit className={SHEET_ROW_CLASS}>ocultar planes de quien organiza</PendingSubmit>
                  </form>
                </>
              ) : null}

              {canEditOrCancel ? (
                <details className="group rounded-2xl bg-bg-raised">
                  <summary className={SHEET_ROW_CLASS + " cursor-pointer list-none text-warning [&::-webkit-details-marker]:hidden"}>cancelar plan</summary>
                  <form action={cancelPlanFormAction} className="space-y-3 px-4 pb-4">
                    <input type="hidden" name="event_id" value={event.id} />
                    <input type="hidden" name="slug" value={slug} />
                    <p className="text-secondary text-text-secondary">
                      {seriesDates.length > 1 ? "esto cancela solo esta fecha para todos; las otras de la serie siguen." : "esto cancela el plan para todos."}{" "}
                      {goingCount > 0 ? "ya hay " + goingCount + " " + (goingCount === 1 ? "persona anotada" : "personas anotadas") + " - les avisamos." : ""}
                    </p>
                    <textarea name="note" aria-label="nota para quienes se anotaron" placeholder="nota para quienes se anotaron (opcional)" className={FIELD_CLASS + " h-auto min-h-[88px] py-3"} />
                    <SubmitButton variant="danger" className="w-full">
                      sí, cancelar plan
                    </SubmitButton>
                  </form>
                </details>
              ) : null}

              {/* Nobody reports their own plan; co-hosts, organizers and admins still can. */}
              {!isHost ? (
                <details className="rounded-2xl bg-bg-raised">
                  <summary className={SHEET_ROW_CLASS + " cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>reportar este plan</summary>
                  <form action={reportEventAction} className="space-y-3 px-4 pb-4">
                    <input type="hidden" name="event_id" value={event.id} />
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="community_id" value={event.communityId} />
                    <div className="flex flex-col">
                      {REPORT_REASONS.map((r) => (
                        <label key={r.value} className="flex min-h-11 items-center gap-3 text-secondary text-text-primary">
                          <input type="radio" name="reason" value={r.value} required />
                          {r.label}
                        </label>
                      ))}
                    </div>
                    <textarea name="details" aria-label="contanos más sobre el reporte" placeholder="contanos más (opcional)" className={FIELD_CLASS + " h-auto min-h-[88px] py-3"} />
                    <SubmitButton variant="secondary" className="w-full">
                      enviar reporte
                    </SubmitButton>
                  </form>
                </details>
              ) : null}

              {/* "report a person" and "block" (mockup 17, ticket 010) - targets whoever organizes this plan. */}
              {!isHost ? (
                <details className="rounded-2xl bg-bg-raised">
                  <summary className={SHEET_ROW_CLASS + " cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>reportar o bloquear a quien organiza</summary>
                  <form action={reportUserAction} className="space-y-3 px-4 pb-4">
                    <input type="hidden" name="target_user_id" value={event.hostId} />
                    <input type="hidden" name="event_id" value={event.id} />
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="community_id" value={event.communityId} />
                    <div className="flex flex-col">
                      {REPORT_REASONS.map((r) => (
                        <label key={r.value} className="flex min-h-11 items-center gap-3 text-secondary text-text-primary">
                          <input type="radio" name="reason" value={r.value} required />
                          {r.label}
                        </label>
                      ))}
                    </div>
                    <textarea name="details" aria-label="contanos más sobre el reporte" placeholder="contanos más (opcional)" className={FIELD_CLASS + " h-auto min-h-[88px] py-3"} />
                    <SubmitButton variant="secondary" className="w-full">
                      reportar a quien organiza
                    </SubmitButton>
                  </form>
                </details>
              ) : null}

              {/* ticket 014: a confirmation step before blocking - no longer a one-click form. */}
              {!isHost ? <BlockConfirm userId={event.hostId} redirectTo={eventPath} label="a quien organiza" /> : null}

              {event.sourceUrl ? (
                <p className="px-1 pt-1 text-caption break-all text-text-tertiary">
                  importado de{" "}
                  <a href={event.sourceUrl} className="underline">
                    {event.sourceUrl}
                  </a>
                </p>
              ) : null}
            </div>
          </ActionSheet>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="rounded-full bg-black/45 px-3 py-1.5 text-caption text-white backdrop-blur">{EVENT_TYPE_LABELS[event.type]}</span>
          {event.locationType !== "in_person" ? (
            <span className="rounded-full bg-black/45 px-3 py-1.5 text-caption text-white backdrop-blur">{LOCATION_TYPE_LABELS[event.locationType]}</span>
          ) : null}
          {event.sourceUrl ? (
            <a href={event.sourceUrl} rel="noopener noreferrer" className="rounded-full bg-black/45 px-3 py-1.5 text-caption text-white backdrop-blur">
              también en {sourceHost(event.sourceUrl)} ↗
            </a>
          ) : null}
          {event.status !== "published" ? <Badge tone="warning">{STATUS_LABELS[event.status] ?? event.status}</Badge> : null}
        </div>
        <h1 className="mt-3 text-title-detail text-white lowercase">{event.title}</h1>
        {/* P0G-11: a hard-deleted host (or one still inside the pending-deletion window) falls back here - spec 3.1's "host que ya no está en barrio" edge case. */}
        <p className="mt-3 flex items-center gap-2.5 text-secondary text-white/90">
          <Avatar name={isHost ? "vos" : (event.hostDisplayName ?? "?")} seed={event.hostId} className="!h-7 !w-7 !text-tab" />
          <span>
            organiza <span className="font-semibold text-white">{hostName}</span>
          </span>
        </p>
      </section>

      <main className="flex-1 space-y-4 px-[22px] pt-4 pb-6">
        {/* Key facts (mockup 05): when, where, spots, type - one card instead of a row of badges and loose lines. */}
        <dl data-testid="plan-facts" className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-card border border-line bg-bg-card p-5">
          <div className="space-y-0.5">
            <dt className="text-caption text-text-tertiary">cuándo</dt>
            <dd className="text-row">
              {formatDay(startDate, tz, { weekday: "short", day: "numeric", month: "short" }).replace(",", "")} · {formatClock(startDate, tz)}
              <LocalTimeHint startAt={event.startAt} communityTimeZone={tz} />
            </dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-caption text-text-tertiary">dónde</dt>
            <dd className="text-row break-words">
              {whereLabel}
              {event.locationType !== "online" && event.address && event.zone ? <span className="block text-caption text-text-tertiary">{event.zone}</span> : null}
              {event.locationType !== "online" && !event.address ? (
                <span className="mt-1 flex items-center gap-1.5 text-caption leading-4 text-text-tertiary">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="5" y="11" width="14" height="9" rx="2" />
                    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                  </svg>
                  la dirección aparece cuando confirmás
                </span>
              ) : null}
            </dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-caption text-text-tertiary">cupo</dt>
            <dd className="text-row">
              <LiveGoingCount eventId={event.id} serverCount={goingCount} /> de {event.maxPeople}
            </dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-caption text-text-tertiary">tipo</dt>
            <dd className="text-row">{EVENT_TYPE_LABELS[event.type]}</dd>
          </div>
        </dl>

        {/* "quién va" (ticket 014): avatars link to each person, where reporting or blocking them lives. */}
        {attendees.length > 0 ? (
          <section aria-label="quién va" className="flex items-center gap-3">
            <div className="flex -space-x-2">
              {shownAttendees.map((attendee) => (
                <Link
                  key={attendee.userId}
                  href={"/c/" + slug + "/members/" + attendee.userId}
                  aria-label={attendee.firstName || "sin nombre"}
                  className={
                    "inline-flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br text-caption font-semibold text-white ring-2 ring-bg-base focus-visible:ring-accent-warm focus-visible:outline-none " +
                    gradientFor(attendee.userId)
                  }
                >
                  {initialsOf(attendee.firstName || "?")}
                </Link>
              ))}
            </div>
            <div className="min-w-0 text-secondary">
              <p className="text-text-tertiary">quién va</p>
              <p className="truncate text-text-primary">{attendeeSummary}</p>
            </div>
          </section>
        ) : goingCount > 0 && !managesEvent ? (
          <p className="text-secondary text-text-secondary">{goingCount === 1 ? "ya va 1 persona" : "ya van " + goingCount + " personas"} · confirmá para ver quiénes</p>
        ) : null}

        {myScoutInvite ? (
          <FrostedCard className="space-y-1">
            <p className="text-label font-semibold">te invitamos a este plan</p>
            <p>{myScoutInvite.reason}</p>
          </FrostedCard>
        ) : !organizesThis ? (
          <FrostedCard className="space-y-1">
            <p className="text-label font-semibold">por qué te recomendamos este plan</p>
            <p>{reason}</p>
          </FrostedCard>
        ) : null}

        {event.description ? <p className="text-body whitespace-pre-line text-text-secondary">{event.description}</p> : null}

        <SeriesSection slug={slug} eventId={event.id} timeZone={tz} dates={seriesDates} canManage={managesEvent} now={renderedAt} />

        {hasAnswered ? rsvp : null}
        {event.status === "published" && planEnded ? (
          <p className="text-body text-text-secondary" data-testid="plan-ended">
            este plan ya terminó.
          </p>
        ) : null}

        {/* P0G-14: "se liberó un lugar" - a 6h claim window for the next waitlisted member. */}
        {myWaitlistOffer ? (
          <Card className="space-y-2" data-testid="waitlist-offer">
            <p className="text-label">se liberó un lugar en este plan</p>
            <p className="text-text-tertiary">
              tenés hasta las {formatClock(new Date(myWaitlistOffer.expiresAt), tz)} del{" "}
              {formatDay(new Date(myWaitlistOffer.expiresAt), tz, { day: "numeric", month: "long" })} para decirnos. si no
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
            <p className="text-label">¿seguís yendo a este plan?</p>
            <p className="text-text-tertiary">
              hay gente en espera. contestá antes de las {formatClock(new Date(myGoingConfirmationPrompt.expiresAt), tz)} o le damos tu
              lugar a la próxima persona.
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

        {event.status === "published" && myRsvp === "going" && (!planEnded || isCheckinWindowOpen({ startAt: event.startAt, endAt: event.endAt })) ? (
          <RowLink href={eventPath + "/ticket"} title="mi entrada" sub="ver mi código para el check-in →" />
        ) : null}

        {isHelpButtonEnabled() &&
        event.status === "published" &&
        myRsvp === "going" &&
        event.locationType !== "online" &&
        isCheckinWindowOpen({ startAt: event.startAt, endAt: event.endAt }) ? (
          <RowLink href={eventPath + "/ayuda"} testId="help-button" title="necesito ayuda" sub="911 y aviso a quienes organizan →" tone="warning" />
        ) : null}

        {event.locationType !== "in_person" ? (
          <Card className="space-y-1">
            <p className="text-caption text-text-tertiary">link para {event.locationType === "hybrid" ? "sumarte online" : "conectarte"}</p>
            {event.onlineUrl ? (
              <a href={event.onlineUrl} className="break-all text-highlight underline">
                {event.onlineUrl}
              </a>
            ) : (
              <p className="text-text-secondary">se muestra cuando te anotás con &quot;voy&quot;.</p>
            )}
          </Card>
        ) : null}

        {event.whatsappUrl ? (
          <Card className="space-y-1">
            <p className="text-caption text-text-tertiary">grupo de WhatsApp</p>
            <a href={event.whatsappUrl} rel="noopener noreferrer" className="break-all text-highlight underline">
              {event.whatsappUrl}
            </a>
          </Card>
        ) : null}

        {event.accessibilityNotes ? (
          <Card className="space-y-1">
            <p className="text-caption text-text-tertiary">accesibilidad</p>
            <p className="whitespace-pre-line text-text-primary">{event.accessibilityNotes}</p>
          </Card>
        ) : null}

        {/* Host tools (host, co-hosts, organizers, admins): one block so a host sees "their plan" at a glance. */}
        {managesEvent || (isHost && (approval || scoutSummary)) ? (
          <section data-testid="host-tools" className="space-y-3 rounded-card border border-line-strong bg-bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-heading">tu plan</h2>
              {canEditOrCancel ? (
                <Link href={eventPath + "/edit"} className={buttonClassName("secondary", "sm", "min-h-11")}>
                  editar plan
                </Link>
              ) : null}
            </div>

            {isHost && approval && approval.status !== "not_required" ? (
              <div className="rounded-2xl bg-warning-surface px-4 py-3 text-secondary">
                <p className="font-semibold text-warning">estado de tu propuesta</p>
                <p className="text-text-primary">{APPROVAL_NOTE_LABELS[approval.status] ?? approval.status}</p>
                {approval.reason ? <p className="text-text-tertiary">{approval.reason}</p> : null}
              </div>
            ) : null}

            {isHost && scoutSummary ? (
              <div className="rounded-2xl bg-bg-raised px-4 py-3 text-secondary">
                <p className="font-semibold">scout: a quién le llegó</p>
                <p className="text-text-secondary">
                  invitamos a {scoutSummary.invited} personas · {scoutSummary.going} van · {scoutSummary.declined} no van
                </p>
              </div>
            ) : null}

            {/* Host summary (feat/host-plan-summary): who's coming at a glance, then check-in and a jump to the avisos form. */}
            {hostSummary ? (
              <div data-testid="host-summary" className="space-y-3 rounded-2xl bg-bg-raised px-4 py-4">
                <p className="text-secondary text-text-secondary">
                  <span className="text-stat text-text-primary">
                    {hostSummary.going} de {event.maxPeople} van
                  </span>{" "}
                  · {hostSummary.maybe} quizás · {hostSummary.waitlist} en espera
                </p>
                <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-white/8">
                  <div
                    className="h-full rounded-full bg-success"
                    style={{ width: Math.min(100, Math.round((hostSummary.going / Math.max(1, event.maxPeople)) * 100)) + "%" }}
                  />
                </div>
                {hostSummary.guestNames.length > 0 ? (
                  <p className="text-secondary text-text-secondary">van: {hostSummary.guestNames.join(", ")}</p>
                ) : (
                  <p className="text-secondary text-text-secondary">todavía no se anotó nadie.</p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Link href={eventPath + "/check-in"} className={buttonClassName("primary", "sm", "min-h-11 w-full whitespace-nowrap")}>
                    check-in
                  </Link>
                  {canSendAnnouncement ? (
                    <AnnounceJump className={buttonClassName("secondary", "sm", "min-h-11 w-full whitespace-nowrap")}>
                      mandar un aviso
                    </AnnounceJump>
                  ) : null}
                </div>
              </div>
            ) : null}

            {feedbackAggregate ? (
              <div className="space-y-2 rounded-2xl bg-bg-raised px-4 py-3">
                <p className="text-label">feedback del plan</p>
                {feedbackAggregate.ready ? (
                  <>
                    <p className="text-secondary text-text-primary">
                      {feedbackAggregate.responseCount} respuestas · plan {feedbackAggregate.avgRating?.toFixed(1)} / 5 · host{" "}
                      {feedbackAggregate.avgHostRating?.toFixed(1)} / 5
                    </p>
                    {Object.keys(feedbackAggregate.tagCounts).length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {sortedTagCounts(feedbackAggregate.tagCounts).map(([tag, count]) => (
                          <Badge key={tag}>
                            {tag} · {count}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                  </>
                ) : (
                  <p className="text-secondary text-text-secondary">{feedbackNotReadyMessage({ startAt: event.startAt, endAt: event.endAt }, tz, renderedAt)}</p>
                )}
              </div>
            ) : null}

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
          </section>
        ) : (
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
        )}

        {announcements.length > 0 || canSendAnnouncement ? (
          <Card id="avisos" className="scroll-mt-4 space-y-3" data-testid="announcements">
            <p className="text-label">avisos de quien organiza</p>
            {announcements.length > 0 ? (
              <ul className="space-y-3">
                {announcements.map((announcement) => (
                  <li key={announcement.id} data-testid="announcement" className="space-y-1">
                    <p className="text-caption text-text-tertiary">
                      {announcement.authorName} · {formatNoticeAge(announcement.createdAt, renderedAt)}
                    </p>
                    {/* Member text: plain text only (React escapes it), line breaks kept by CSS. */}
                    <p className="break-words whitespace-pre-wrap text-text-primary">{announcement.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-secondary text-text-secondary">todavía no hay avisos para este plan.</p>
            )}
            {canSendAnnouncement ? (
              <details className="rounded-2xl border border-line p-4">
                <summary className="flex min-h-11 cursor-pointer items-center text-secondary text-highlight">avisar a los invitados</summary>
                <div className="mt-3">
                  <AnnouncementForm communitySlug={slug} eventId={event.id} initialRemaining={announcementsRemaining} />
                </div>
              </details>
            ) : null}
          </Card>
        ) : null}

        {canLeaveFeedback ? (
          <RowLink href={eventPath + "/feedback"} title="¿cómo estuvo?" sub="dejá tu feedback →" />
        ) : feedbackAlreadySubmitted ? (
          <p className="text-secondary text-text-secondary">ya dejaste tu feedback para este plan.</p>
        ) : null}

        {reported ? <FormNotice message="gracias, lo revisamos." /> : null}
        {reportedUser ? <FormNotice message="gracias, lo revisamos." /> : null}
        {blocked ? <FormNotice message="listo, bloqueada. no va a ver tus planes ni rsvps, y vos no vas a ver los suyos." /> : null}
        {hidden === "less" ? (
          <FormNotice message="listo, vas a ver menos planes así en tu feed. lo podés deshacer en tu perfil > ocultos." />
        ) : hidden ? (
          <FormNotice message="listo, no lo vas a ver más en tu feed. lo podés deshacer en tu perfil > ocultos." />
        ) : null}
        {error && !["cancel_denied", "cancel_failed", "offer_failed", "prompt_failed"].includes(error) ? (
          <FormNotice message="no pudimos completar esa acción. probá de nuevo." />
        ) : null}

        {cancelled ? <FormNotice message="cancelaste el plan." /> : null}
        {seriesCancelled ? (
          <FormNotice
            message={
              "cancelaste " + seriesCancelled + " " + (seriesCancelled === "1" ? "fecha" : "fechas") + " de la serie." +
              (seriesSkipped ? " " + seriesSkipped + " no las pudimos cancelar: no tenés permiso en esas fechas." : "")
            }
          />
        ) : null}
        {error === "cancel_denied" ? <FormError message="no podés cancelar este plan." /> : null}
        {error === "cancel_failed" ? <FormError message="no pudimos cancelar el plan. probá de nuevo." /> : null}

        {claimed ? <FormNotice message="listo, confirmamos tu lugar." /> : null}
        {error === "offer_failed" ? <FormError message="no pudimos confirmar tu lugar. puede que ya haya expirado - fijate si tenés uno nuevo." /> : null}
        {answered === "yes" ? <FormNotice message="gracias, te esperamos." /> : null}
        {answered === "no" ? <FormNotice message="listo, bajaste tu lugar. le avisamos a la próxima persona en espera." /> : null}
        {error === "prompt_failed" ? <FormError message="no pudimos guardar tu respuesta. probá de nuevo." /> : null}

        {/* One primary action (mockup 05): until the member answers, quizás / voy stay pinned above the tab bar. */}
        {!hasAnswered && rsvp ? (
          <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 lg:bottom-4 -mx-[22px] bg-gradient-to-t from-bg-base from-75% to-transparent px-[22px] pt-8 pb-2">
            {rsvp}
          </div>
        ) : null}
      </main>

      <MemberTabBar communitySlug={slug} />
    </div>
  );
}

/** "luma" from https://lu.ma/..., otherwise the bare host. */
function sourceHost(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host === "lu.ma" || host.endsWith("luma.com")) return "luma";
    return host;
  } catch {
    return "otro sitio";
  }
}

/** A tappable card row: title, one line under it, the whole row is the link. */
function RowLink({
  href,
  title,
  sub,
  tone,
  testId,
  raised = false,
}: {
  href: string;
  title: string;
  sub: string;
  tone?: "warning";
  testId?: string;
  raised?: boolean;
}) {
  return (
    <Link
      href={href}
      data-testid={testId}
      className={
        "flex min-h-[60px] flex-col justify-center rounded-2xl px-4 py-3 transition-colors focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none " +
        (raised ? "bg-bg-raised hover:bg-white/10" : "border border-line bg-bg-card hover:bg-bg-raised") +
        (tone === "warning" ? " border-warning-line bg-warning-surface" : "")
      }
    >
      <span className="text-label">{title}</span>
      <span className={"text-secondary " + (tone === "warning" ? "text-warning" : "text-highlight")}>{sub}</span>
    </Link>
  );
}
