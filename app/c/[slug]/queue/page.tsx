import Link from "next/link";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { roleLabel } from "@/lib/communities/role-labels";
import { EVENT_TYPE_LABELS, EVENT_TYPES, LOCATION_TYPE_LABELS } from "@/lib/events/labels";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { approveProposalAction, declineProposalAction, requestChangesAction } from "@/lib/approvals/actions";
import { listApprovalQueue } from "@/lib/approvals/service";
import { canApprove, type EventType } from "@/lib/policy";
import { formatDay, formatClock } from "@/lib/time/zone";
import { SubmitButton } from "@/components/ui/submit-button";
import { httpUrlOrNull, linkLabel } from "@/lib/approvals/link";
import { memberLabel } from "@/lib/profile/labels";
import { BackBar } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";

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

  if (!canApprove(ctx.role)) {
    return (
      <div className="flex flex-1 flex-col">
        <BackBar href={`/c/${slug}/panel`} />
        <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
          <h1 className="text-title-detail lowercase">para aprobar</h1>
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
      <BackBar href={`/c/${slug}/panel`} />
      <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-title lowercase">para aprobar</h1>
          <p className="text-heading text-text-secondary" aria-label={`${queue.length} en la cola`}>
            {queue.length}
          </p>
        </div>

        {decided ? <FormNotice message="listo, guardamos tu decisión." /> : null}
        {error === "note_required" && !errorEventId ? (
          <FormError message={NOTE_REQUIRED_MESSAGE} />
        ) : error && error !== "note_required" ? (
          <FormError message="no pudimos guardar esa decisión. probá de nuevo." />
        ) : null}

        <div className="-mx-[22px] flex gap-2 overflow-x-auto px-[22px] pb-1 [scrollbar-width:none]">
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
          <EmptyState title="todo al día" description="todo al día. no hay nada para aprobar." />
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
                  <div className="flex items-start gap-3.5">
                    <Avatar name={EVENT_TYPE_LABELS[item.type]} seed={item.type} size={56} shape="tile" />
                    <div className="min-w-0 flex-1">
                      <p className="text-heading break-words">
                        <Link href={`/c/${slug}/events/${item.eventId}`} className="relative underline-offset-4 after:absolute after:inset-x-0 after:-inset-y-3.5 after:content-[''] hover:underline">
                          {item.title}
                        </Link>
                      </p>
                      <p className="text-caption text-text-tertiary">
                        {formatDay(startDate, ctx.communityTimeZone, { day: "numeric", month: "long" })} ·{" "}
                        {formatClock(startDate, ctx.communityTimeZone)} ·{" "}
                        {LOCATION_TYPE_LABELS[item.locationType]} · {item.maxPeople} cupos
                      </p>
                    </div>
                  </div>
                  {item.description ? (
                    <p className="text-secondary whitespace-pre-line text-text-primary" data-testid="queue-description">
                      {item.description}
                    </p>
                  ) : (
                    <p className="text-secondary text-text-secondary">sin descripción.</p>
                  )}
                  <dl className="space-y-1 text-secondary">
                    <div className="flex gap-2">
                      <dt className="text-text-tertiary">lugar</dt>
                      <dd className="text-text-primary" data-testid="queue-place">
                        {[item.address, item.zone].filter(Boolean).join(" · ") || (item.locationType === "online" ? "online" : "sin lugar todavía")}
                      </dd>
                    </div>
                    {httpUrlOrNull(item.linkUrl) ? (
                      <div className="flex gap-2">
                        <dt className="text-text-tertiary">link</dt>
                        <dd className="min-w-0 break-all">
                          <a href={httpUrlOrNull(item.linkUrl) ?? undefined} target="_blank" rel="noopener noreferrer" className="text-highlight underline">
                            {linkLabel(item.linkUrl)}
                          </a>
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  <p className="text-secondary text-text-primary">
                    propone{" "}
                    <Link href={`/c/${slug}/members/${item.hostId}`} className="font-semibold underline">
                      {memberLabel(item.hostDisplayName)}
                    </Link>
                    {item.hostRole ? ` · ${roleLabel(item.hostRole)}` : ""}
                  </p>
                  <p className="text-secondary text-warning">{whyLabel}</p>

                  <form className="space-y-2">
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="community_id" value={ctx.communityId} />
                    <input type="hidden" name="event_id" value={item.eventId} />
                    <textarea
                      name="reason"
                      aria-label="nota para quien propuso"
                      placeholder="nota para quien propuso"
                      className="field-sizing-content min-h-11 w-full resize-none rounded-field border border-line-strong bg-bg-base px-4 py-2.5 text-body text-text-primary placeholder:text-text-tertiary focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
                      rows={1}
                      aria-invalid={noteMissing ? true : undefined}
                      aria-describedby={noteMissing ? `note-error-${item.eventId}` : undefined}
                    />
                    <p className="text-caption text-text-tertiary">la nota es obligatoria para rechazar o pedir cambios.</p>
                    {noteMissing ? (
                      <p id={`note-error-${item.eventId}`} role="alert" className="text-secondary text-warning">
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
