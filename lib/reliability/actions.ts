"use server";

// Ticket 022: the check-in screen's no-show controls, called directly from
// its client component like ticket 020's actions. Same guard (host,
// co-host, organizer, admin); the SQL functions re-check it and enforce
// the marking window.
import { requireCanCheckIn } from "@/lib/checkin/require-can-check-in";
import { clearNoShow, markNoShow, type NoShowResult } from "./service";

export type NoShowActionResult = ({ ok: true } & NoShowResult) | { ok: false; message: string };

async function run(communitySlug: string, eventId: string, rsvpId: string, change: typeof markNoShow): Promise<NoShowActionResult> {
  try {
    const ctx = await requireCanCheckIn(communitySlug, eventId);
    return { ok: true, ...(await change(ctx.supabase, rsvpId)) };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "no pudimos completar la acción." };
  }
}

export async function markNoShowAction(communitySlug: string, eventId: string, rsvpId: string): Promise<NoShowActionResult> {
  return run(communitySlug, eventId, rsvpId, markNoShow);
}

export async function clearNoShowAction(communitySlug: string, eventId: string, rsvpId: string): Promise<NoShowActionResult> {
  return run(communitySlug, eventId, rsvpId, clearNoShow);
}
