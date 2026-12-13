"use server";

import { canProposeEventType } from "@/lib/policy";
import { importEventFromUrl, type ImportResult, type SourceSite } from "./link-import";
import { requireCommunityMember } from "./require-community-member";
import { isSafetyChecklistComplete } from "./safety-checklist";
import { proposeEvent, type ProposedEvent } from "./service";
import {
  hasProposeEventFormErrors,
  validateProposeEventForm,
  type ProposeEventFormErrors,
  type ProposeEventFormInput,
} from "./validation";

export type ProposeEventActionInput = ProposeEventFormInput & {
  communitySlug: string;
  description: string;
  sourceSite?: SourceSite | null;
  sourceUrl?: string | null;
  sourceRaw?: Record<string, unknown> | null;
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

  const errors = validateProposeEventForm(input, ctx.role);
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
    startAt: new Date(input.startAt).toISOString(),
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

  return { ok: true, events };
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
