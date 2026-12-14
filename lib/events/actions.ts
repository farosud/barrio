"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canManageEvent, canProposeEventType } from "@/lib/policy";
import { getScoutPreview, submitScoutInvites } from "@/lib/scout/service";
import type { ScoutCandidate } from "@/lib/scout/types";
import {
  hasEditEventFormErrors,
  validateEditEventForm,
  type EditEventFormErrors,
  type EditEventFormInput,
} from "./edit-validation";
import { importEventFromUrl, type ImportResult, type SourceSite } from "./link-import";
import { requireCommunityMember } from "./require-community-member";
import { isSafetyChecklistComplete } from "./safety-checklist";
import {
  cancelPlanCascade,
  getEventDetail,
  getHostRole,
  isEventCohost,
  proposeEvent,
  updatePlan,
  type ProposedEvent,
} from "./service";
import {
  hasProposeEventFormErrors,
  validateProposeEventForm,
  type ProposeEventFormErrors,
  type ProposeEventFormInput,
} from "./validation";
import { getGoingCount } from "@/lib/rsvp/service";
import { setEventExtras } from "./extras";
import { parseZonedLocal } from "@/lib/time/zone";

export type ProposeEventActionInput = ProposeEventFormInput & {
  communitySlug: string;
  description: string;
  sourceSite?: SourceSite | null;
  sourceUrl?: string | null;
  sourceRaw?: Record<string, unknown> | null;
  /** The scout preview ids the host kept after toggling some off (ticket 012). Ignored unless audience is "scout". */
  scoutUserIds?: string[];
};

export type ProposeEventActionResult =
  | { ok: true; events: ProposedEvent[] }
  | { ok: false; errors: ProposeEventFormErrors; message?: string };

/**
 * Validates and saves a proposal (lib/policy decides publish vs pending vs
 * rejected before ever reaching the database - see
 * supabase/migrations/20261213010002_ticket006_propose_event.sql for the
 * same checks enforced again, server-side, as defense in depth). Called
 * directly from the client propose form, not bound to a <form action> -
 * the form's conditional fields (format, link import, repeat weekly,
 * checklist) need client state that a plain Server Action form can't
 * drive, unlike ticket 004's onboarding screens.
 */
export async function proposeEventAction(input: ProposeEventActionInput): Promise<ProposeEventActionResult> {
  const ctx = await requireCommunityMember(input.communitySlug);

  if (!ctx.emailVerified) {
    return { ok: false, errors: {}, message: "confirmá tu email para proponer un plan." };
  }

  const errors = validateProposeEventForm(input, ctx.role, ctx.communityTimeZone);
  if (!input.type || !canProposeEventType(ctx.role, input.type)) {
    errors.type = "no podés proponer este tipo de plan con tu rol actual.";
  }

  if (hasProposeEventFormErrors(errors)) {
    return { ok: false, errors };
  }

  const events = await proposeEvent(ctx.supabase, {
    communityId: ctx.communityId,
    type: input.type!,
    title: input.title.trim(),
    description: input.description.trim() || null,
    locationType: input.locationType,
    startAt: parseZonedLocal(input.startAt, ctx.communityTimeZone).toISOString(),
    endAt: input.endAt ? parseZonedLocal(input.endAt, ctx.communityTimeZone).toISOString() : null,
    maxPeople: Number(input.maxPeople),
    audience: input.audience,
    address: input.locationType === "online" ? null : input.address.trim() || null,
    onlineUrl: input.locationType === "in_person" ? null : input.onlineUrl.trim() || null,
    repeatWeekly: input.repeatWeekly,
    checklistAcknowledged: isSafetyChecklistComplete(input.checklistCheckedIds),
    sourceSite: input.sourceSite ?? null,
    sourceUrl: input.sourceUrl ?? null,
    sourceRaw: input.sourceRaw ?? null,
  });

  if (input.accessibilityNotes?.trim() || input.whatsappUrl?.trim()) {
    for (const created of events) {
      try {
        await setEventExtras(ctx.supabase, created.id, { accessibilityNotes: input.accessibilityNotes, whatsappUrl: input.whatsappUrl });
      } catch {
        // The plan exists already; the host can add these from "editar plan".
      }
    }
  }

  // Scout invites are only ever stored for the first occurrence - ticket
  // 012 and ticket 006's "repeat weekly" were never specified together,
  // and scouting the same ~5 people into 8 weekly occurrences at once
  // would blow past the weekly cap by design. A decision, not a bug.
  const [firstEvent] = events;
  if (input.audience === "scout" && firstEvent && input.scoutUserIds?.length) {
    await submitScoutInvites(ctx.supabase, firstEvent.id, input.scoutUserIds);
  }

  return { ok: true, events };
}

/**
 * The scout preview for the propose form's current type/day/time, before
 * the event exists (ticket 012: "show a preview of about 5 suggested
 * members" while still filling out the form).
 */
export async function getScoutPreviewAction(
  communitySlug: string,
  input: { type: ProposeEventFormInput["type"]; startAt: string },
): Promise<{ ok: true; candidates: ScoutCandidate[] } | { ok: false; message: string }> {
  const ctx = await requireCommunityMember(communitySlug);
  if (!ctx.emailVerified) {
    return { ok: false, message: "confirmá tu email para usar el scout." };
  }
  if (!input.type) {
    return { ok: false, message: "elegí un tipo de plan primero." };
  }
  const startAt = parseZonedLocal(input.startAt, ctx.communityTimeZone);
  if (Number.isNaN(startAt.getTime())) {
    return { ok: false, message: "elegí un día y una hora primero." };
  }

  const candidates = await getScoutPreview(ctx.supabase, {
    communityId: ctx.communityId,
    eventType: input.type,
    startAt: startAt.toISOString(),
  });
  return { ok: true, candidates };
}

/**
 * "traer": imports an event from a public link for the propose form to
 * prefill. Membership-gated (not anon-callable) mostly to keep this an
 * authenticated feature, same as the rest of the app - the real safety
 * property is in lib/events/link-import.ts, which only ever fetches
 * public http(s) pages and is injected with fixtures in every test.
 */
export async function importEventLinkAction(communitySlug: string, url: string): Promise<ImportResult> {
  const ctx = await requireCommunityMember(communitySlug);
  if (!ctx.emailVerified) {
    return { ok: false, reason: "confirmá tu email para importar un link." };
  }
  return importEventFromUrl(url);
}

/** Only an event that can still be acted on (not already rejected/cancelled) may be edited or cancelled (ticket 013). */
const EDITABLE_STATUSES = new Set(["pending_approval", "published"]);

export type UpdatePlanActionInput = EditEventFormInput & {
  communitySlug: string;
  eventId: string;
  description: string;
};

export type UpdatePlanActionResult = { ok: true } | { ok: false; errors: EditEventFormErrors; message?: string };

/**
 * Edits one event occurrence - validates and saves via lib/policy's
 * canManageEvent() first (clear message, no round trip), then calls
 * update_plan() (supabase/migrations/20261213080001_ticket013_update_plan.sql,
 * named to avoid colliding with a parallel ticket's own event functions -
 * see that migration's comment), which re-checks everything server-side
 * as defense in depth. Editing a single occurrence of a weekly repeat
 * never touches its sibling rows, since each occurrence is its own event
 * row (ticket 006).
 */
export async function updatePlanAction(input: UpdatePlanActionInput): Promise<UpdatePlanActionResult> {
  const ctx = await requireCommunityMember(input.communitySlug);

  const event = await getEventDetail(ctx.supabase, input.eventId, ctx.userId);
  if (!event || event.communityId !== ctx.communityId) {
    return { ok: false, errors: {}, message: "no encontramos este plan." };
  }

  const [isCohost, hostRole, goingCount] = await Promise.all([
    isEventCohost(ctx.supabase, input.eventId, ctx.userId),
    getHostRole(ctx.supabase, ctx.communityId, event.hostId),
    getGoingCount(ctx.supabase, input.eventId),
  ]);

  if (!canManageEvent({ role: ctx.role, isHost: event.hostId === ctx.userId, isCohost })) {
    return { ok: false, errors: {}, message: "no podés editar este plan." };
  }

  if (!EDITABLE_STATUSES.has(event.status)) {
    return { ok: false, errors: {}, message: "este plan ya no se puede editar." };
  }

  const errors = validateEditEventForm(input, { currentType: event.type, hostRole, goingCount, timeZone: ctx.communityTimeZone });
  if (hasEditEventFormErrors(errors)) {
    return { ok: false, errors };
  }

  try {
    await updatePlan(ctx.supabase, input.eventId, {
      title: input.title.trim(),
      description: input.description.trim() || null,
      type: input.type,
      startAt: parseZonedLocal(input.startAt, ctx.communityTimeZone).toISOString(),
      endAt: input.endAt ? parseZonedLocal(input.endAt, ctx.communityTimeZone).toISOString() : null,
      locationType: input.locationType,
      address: input.locationType === "online" ? null : input.address.trim() || null,
      onlineUrl: input.locationType === "in_person" ? null : input.onlineUrl.trim() || null,
      maxPeople: Number(input.maxPeople),
    });
    await setEventExtras(ctx.supabase, input.eventId, { accessibilityNotes: input.accessibilityNotes, whatsappUrl: input.whatsappUrl });
  } catch (error) {
    return { ok: false, errors: {}, message: error instanceof Error ? error.message : "no pudimos guardar los cambios." };
  }

  // The plan page and the feed read the old title/time until they are told to refetch.
  revalidatePath(`/c/${input.communitySlug}/events/${input.eventId}`);
  revalidatePath(`/c/${input.communitySlug}`);
  return { ok: true };
}

/**
 * "cancelar plan": a plain Server Action form bound directly on the event
 * detail page (confirmation + optional note), same shape as
 * lib/approvals/actions.ts's decide() - redirect on denial/failure,
 * redirect with a query flag on success rather than returning a value,
 * since there's no client state here to roll back. Named distinctly from
 * whatever form action a parallel ticket's own cancel/reschedule UI binds
 * on this same page, to keep that later merge a simple two-sided addition
 * rather than a naming conflict.
 */
export async function cancelPlanFormAction(formData: FormData): Promise<void> {
  const slug = String(formData.get("slug") ?? "");
  const eventId = String(formData.get("event_id") ?? "");
  const note = String(formData.get("note") ?? "").trim() || null;

  const ctx = await requireCommunityMember(slug);

  const event = await getEventDetail(ctx.supabase, eventId, ctx.userId);
  if (!event || event.communityId !== ctx.communityId) {
    redirect(`/c/${slug}`);
  }

  const isCohost = await isEventCohost(ctx.supabase, eventId, ctx.userId);
  if (!canManageEvent({ role: ctx.role, isHost: event.hostId === ctx.userId, isCohost })) {
    redirect(`/c/${slug}/events/${eventId}?error=cancel_denied`);
  }

  if (!EDITABLE_STATUSES.has(event.status)) {
    redirect(`/c/${slug}/events/${eventId}?error=cancel_denied`);
  }

  try {
    await cancelPlanCascade(ctx.supabase, eventId, note);
  } catch {
    redirect(`/c/${slug}/events/${eventId}?error=cancel_failed`);
  }

  redirect(`/c/${slug}/events/${eventId}?cancelled=1`);
}
