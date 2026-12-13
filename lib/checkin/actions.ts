"use server";

// Ticket 020: Server Actions called directly from the check-in screen's
// client components (the scanner and the manual guest list), same
// pattern as ticket 012's getScoutPreviewAction - not bound to a <form
// action>, since both the scanner and the per-row buttons need to update
// client state (counts, toasts) from the result rather than navigate.
import { canCheckIn } from "@/lib/policy";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { getEventDetail, isEventCohost } from "@/lib/events/service";
import { parseCheckinPayload } from "./qr";
import { checkInByToken, checkInRsvp, undoCheckIn, type CheckInResult } from "./service";

export type CheckInActionResult = ({ ok: true } & CheckInResult) | { ok: false; message: string };

async function requireCanCheckIn(communitySlug: string, eventId: string) {
  const ctx = await requireCommunityMember(communitySlug);
  const event = await getEventDetail(ctx.supabase, eventId, ctx.userId);
  if (!event || event.communityId !== ctx.communityId) {
    throw new Error("no encontramos este plan.");
  }
  const isCohost = await isEventCohost(ctx.supabase, eventId, ctx.userId);
  if (!canCheckIn({ role: ctx.role, isHost: event.hostId === ctx.userId, isCohost })) {
    throw new Error("no podés hacer check-in en este plan.");
  }
  return ctx;
}

function toResult(promise: Promise<CheckInResult>): Promise<CheckInActionResult> {
  return promise.then(
    (result) => ({ ok: true, ...result }),
    (error: unknown) => ({ ok: false, message: error instanceof Error ? error.message : "no pudimos completar la acción." }),
  );
}

export async function manualCheckInAction(communitySlug: string, eventId: string, rsvpId: string): Promise<CheckInActionResult> {
  try {
    const ctx = await requireCanCheckIn(communitySlug, eventId);
    return await toResult(checkInRsvp(ctx.supabase, rsvpId));
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "no pudimos completar la acción." };
  }
}

export async function undoCheckInAction(communitySlug: string, eventId: string, rsvpId: string): Promise<CheckInActionResult> {
  try {
    const ctx = await requireCanCheckIn(communitySlug, eventId);
    return await toResult(undoCheckIn(ctx.supabase, rsvpId));
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "no pudimos completar la acción." };
  }
}

/** The scanner's own decode (camera or "pegá el código") lands here - structurally invalid input never reaches the database. */
export async function scanCheckInAction(communitySlug: string, eventId: string, rawCode: string): Promise<CheckInActionResult> {
  const parsed = parseCheckinPayload(rawCode);
  if (!parsed) {
    return { ok: false, message: "código inválido." };
  }
  try {
    const ctx = await requireCanCheckIn(communitySlug, eventId);
    return await toResult(checkInByToken(ctx.supabase, eventId, parsed.token));
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "no pudimos completar la acción." };
  }
}
