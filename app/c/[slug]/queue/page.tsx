import Link from "next/link";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { roleLabel } from "@/lib/communities/role-labels";
import { getMemberCommunities } from "@/lib/communities/service";
import { EVENT_TYPE_LABELS, EVENT_TYPES, LOCATION_TYPE_LABELS } from "@/lib/events/labels";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { approveProposalAction, declineProposalAction, requestChangesAction } from "@/lib/approvals/actions";
import { listApprovalQueue } from "@/lib/approvals/service";
import { canApprove, type EventType } from "@/lib/policy";
import { formatDay, formatClock } from "@/lib/time/zone";
import { SubmitButton } from "@/components/ui/submit-button";
import { httpUrlOrNull, linkLabel } from "@/lib/approvals/link";
import { memberLabel } from "@/lib/profile/labels";

// Reads the member's session, community and queue per request - never prerendered.
export const instant = false;

type QueuePageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ type?: string; decided?: string; error?: string; event?: string }>;
};

const NOTE_REQUIRED_MESSAGE = "para rechazar o pedir cambios, escribí una nota para quien propuso.";

/**
 * Ticket 007's approval queue (mockup 10): pending proposals for Faro
 * organizers and admins only - lib/policy's canApprove() gates the page
 * (an organizer sees the queue, a member or trusted host sees the same
 * "this is organizers/admins only" message the clickable demo shows),
 * and decide_approval() enforces the same rule again server-side.
 */
export default async function QueuePage({ params, searchParams }: QueuePageProps) {
  const { slug } = await params;
  const { type, decided, error, event: errorEventId } = await searchParams;
  const ctx = await requireCommunityMember(slug);
  const communities = await getMemberCommunities(ctx.supabase);

  if (!canApprove(ctx.role)) {
    return (
      <div className="flex flex-1 flex-col">
        <CommunitySwitcher communities={communities} currentSlug={slug} />
        <main className="flex-1 space-y-4 px-5 pt-2 pb-10">
          <h1 className="text-2xl font-semibold tracking-tight lowercase">para aprobar</h1>
          <Card className="space-y-2">
            <p className="text-text-primary">
              esta cola es solo para organizadores y admins. ahora sos {roleLabel(ctx.role)}.
            </p>
          </Card>
        </main>

        <MemberTabBar communitySlug={slug} />
      </div>
    );
  }

  const typeFilter = type && (EVENT_TYPES as string[]).includes(type) ? (type as EventType) : undefined;
  const queue = await listApprovalQueue(ctx.supabase, ctx.communityId, typeFilter);

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <main className="flex-1 space-y-4 px-5 pt-2 pb-10">
        <div className="flex items-baseline justify-between">
          <h1 className="text-2xl font-semibold tracking-tight lowercase">para aprobar</h1>
          <p className="text-text-muted">{queue.length}</p>
        </div>

        {decided ? <FormNotice message="listo, guardamos tu decisión." /> : null}
        {error === "note_required" && !errorEventId ? (
          <FormError message={NOTE_REQUIRED_MESSAGE} />
        ) : error && error !== "note_required" ? (
          <FormError message="no pudimos guardar esa decisión. probá de nuevo." />
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Link href={`/c/${slug}/queue`}>
            <Chip selected={!typeFilter}>todos</Chip>
          </Link>
          {EVENT_TYPES.map((t) => (
            <Link key={t} href={`/c/${slug}/queue?type=${t}`}>
              <Chip selected={typeFilter === t}>{EVENT_TYPE_LABELS[t]}</Chip>
            </Link>
          ))}
        </div>

        {queue.length === 0 ? (
          <p className="text-text-muted">todo al día. no hay nada para aprobar.</p>
        ) : (
          <div className="space-y-3">
            {queue.map((item) => {
              const startDate = new Date(item.startAt);
              const whyLabel = item.approvalStatus === "changes_requested"
                ? "pediste cambios · esperando respuesta"
                : item.needsSafetyChecklist
                  ? `${EVENT_TYPE_LABELS[item.type]}: necesita el checklist de seguridad`
                  : `${EVENT_TYPE_LABELS[item.type]}: necesita aprobación`;

              const noteMissing = error === "note_required" && errorEventId === item.eventId;

              return (
                <Card key={item.eventId} className="space-y-3">
                  <div>
                    <p className="text-lg font-medium">
                      <Link href={`/c/${slug}/events/${item.eventId}`} className="underline">
                        {item.title}
                      </Link>
                    </p>
                    <p className="text-sm text-text-muted">
                      {formatDay(startDate, ctx.communityTimeZone, { day: "numeric", month: "long" })} ·{" "}
                      {formatClock(startDate, ctx.communityTimeZone)} ·{" "}
                      {LOCATION_TYPE_LABELS[item.locationType]} · {item.maxPeople} cupos
                    </p>
                  </div>
                  {item.description ? (
                    <p className="text-sm whitespace-pre-line text-text-primary" data-testid="queue-description">
                      {item.description}
                    </p>
                  ) : (
                    <p className="text-sm text-text-muted">sin descripción.</p>
                  )}
                  <dl className="space-y-1 text-sm">
                    <div className="flex gap-2">
                      <dt className="text-text-muted">lugar</dt>
                      <dd className="text-text-primary" data-testid="queue-place">
                        {[item.address, item.zone].filter(Boolean).join(" · ") || (item.locationType === "online" ? "online" : "sin lugar todavía")}
                      </dd>
                    </div>
                    {httpUrlOrNull(item.linkUrl) ? (
                      <div className="flex gap-2">
                        <dt className="text-text-muted">link</dt>
                        <dd className="min-w-0 break-all">
                          <a href={httpUrlOrNull(item.linkUrl) ?? undefined} target="_blank" rel="noopener noreferrer" className="text-highlight underline">
                            {linkLabel(item.linkUrl)}
                          </a>
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  <p className="text-sm text-text-primary">
                    propone{" "}
                    <Link href={`/c/${slug}/members/${item.hostId}`} className="font-semibold underline">
                      {memberLabel(item.hostDisplayName)}
                    </Link>
                    {item.hostRole ? ` · ${roleLabel(item.hostRole)}` : ""}
                  </p>
                  <p className="text-sm text-warning">{whyLabel}</p>

                  <form className="space-y-2">
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="community_id" value={ctx.communityId} />
                    <input type="hidden" name="event_id" value={item.eventId} />
                    <textarea
                      name="reason"
                      placeholder="nota para quien propuso (obligatoria para rechazar o pedir cambios)"
                      className="w-full rounded-xl border border-white/10 bg-bg-sheet px-3 py-2 text-sm text-text-primary placeholder:text-text-muted/60"
                      rows={2}
                      aria-invalid={noteMissing ? true : undefined}
                      aria-describedby={noteMissing ? `note-error-${item.eventId}` : undefined}
                    />
                    {noteMissing ? (
                      <p id={`note-error-${item.eventId}`} role="alert" className="text-sm text-warning">
                        {NOTE_REQUIRED_MESSAGE}
                      </p>
                    ) : null}
                    <div className="grid grid-cols-3 gap-2">
                      <SubmitButton formAction={declineProposalAction} variant="secondary" size="md" className="min-w-0 px-2">
                        rechazar
                      </SubmitButton>
                      <SubmitButton formAction={requestChangesAction} variant="secondary" size="md" className="min-w-0 px-2 leading-tight">
                        pedir cambios
                      </SubmitButton>
                      <SubmitButton formAction={approveProposalAction} variant="primary" size="md" className="min-w-0 px-2">
                        aprobar
                      </SubmitButton>
                    </div>
                  </form>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      <MemberTabBar communitySlug={slug} />
    </div>
  );
}
