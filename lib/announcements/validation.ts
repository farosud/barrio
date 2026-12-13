// Ticket 025: host announcements ("avisar a los invitados"). Pure rules and
// copy, unit tested without Docker. Mirrored in SQL by
// post_event_announcement() / event_announcement_daily_limit()
// (supabase/migrations/20261213170001_ticket025_announcements.sql), which
// re-checks every one of them - this file only gives the form its counter
// and a clear message before the round trip.
import { effectiveEndAt, type EventTiming } from "@/lib/feedback/window";

/** Same limit as the event_announcements_body_length check constraint. */
export const ANNOUNCEMENT_MAX_LENGTH = 500;

/** Same number as public.event_announcement_daily_limit(): per event, per rolling 24 hours. */
export const ANNOUNCEMENTS_PER_EVENT_PER_DAY = 3;

export const ANNOUNCEMENT_EMPTY_MESSAGE = "escribí el aviso antes de mandarlo.";
export const ANNOUNCEMENT_TOO_LONG_MESSAGE = `el aviso puede tener hasta ${ANNOUNCEMENT_MAX_LENGTH} caracteres.`;
export const ANNOUNCEMENT_DENIED_MESSAGE = "solo quien organiza este plan puede avisar a los invitados.";
export const ANNOUNCEMENT_LIMIT_MESSAGE = `ya se mandaron ${ANNOUNCEMENTS_PER_EVENT_PER_DAY} avisos por este plan en las últimas 24 horas. probá más tarde.`;
export const ANNOUNCEMENT_FAILED_MESSAGE = "no pudimos mandar el aviso. probá de nuevo.";

/**
 * Length the way Postgres counts it (char_length: code points, not UTF-16
 * units), after trimming - so the counter and the database agree on an
 * emoji being one character.
 */
export function announcementLength(raw: string): number {
  return Array.from(raw.trim()).length;
}

export type AnnouncementBodyResult = { ok: true; body: string } | { ok: false; message: string };

/** Trims, then rejects an empty text and one over 500 characters. */
export function validateAnnouncementBody(raw: unknown): AnnouncementBodyResult {
  if (typeof raw !== "string") return { ok: false, message: ANNOUNCEMENT_EMPTY_MESSAGE };
  const body = raw.trim();
  if (!body) return { ok: false, message: ANNOUNCEMENT_EMPTY_MESSAGE };
  if (Array.from(body).length > ANNOUNCEMENT_MAX_LENGTH) return { ok: false, message: ANNOUNCEMENT_TOO_LONG_MESSAGE };
  return { ok: true, body };
}

/**
 * Why a plan takes no announcements right now, or null when it does: only
 * a published plan that has not ended (end_at, or start_at + 3 hours - the
 * same "ended" ticket 009 uses).
 */
export function announcementClosedReason(event: EventTiming & { status: string }, now: Date = new Date()): string | null {
  if (event.status === "cancelled") return "este plan se canceló, ya no se pueden mandar avisos.";
  if (event.status !== "published") return "este plan todavía no está publicado.";
  if (now.getTime() > effectiveEndAt(event).getTime()) return "este plan ya terminó, ya no se pueden mandar avisos.";
  return null;
}

/** The line under the form: how many announcements are left for this plan. */
export function announcementsRemainingLabel(remaining: number): string {
  const left = Number.isFinite(remaining) ? Math.max(0, Math.floor(remaining)) : 0;
  if (left === 0) {
    return `ya se mandaron los ${ANNOUNCEMENTS_PER_EVENT_PER_DAY} avisos de hoy para este plan. en unas horas vas a poder mandar otro.`;
  }
  if (left === 1) return "te queda 1 aviso para este plan en las próximas 24 horas.";
  return `te quedan ${left} avisos para este plan en las próximas 24 horas.`;
}

/** What the form says after sending. */
export function announcementSentMessage(recipientCount: number): string {
  if (!Number.isFinite(recipientCount) || recipientCount <= 0) {
    return "listo, quedó publicado en el plan. todavía no hay invitados para avisarles.";
  }
  if (recipientCount === 1) return "listo, le avisamos a 1 persona.";
  return `listo, les avisamos a ${Math.floor(recipientCount)} personas.`;
}

// The messages post_event_announcement() raises, mapped to what the form
// shows. Anything else (a network or database error) becomes the generic
// message - raw error text never reaches the page.
const SQL_MESSAGES: [string, string][] = [
  ["no encontramos este plan", "no encontramos este plan."],
  ["solo quien organiza este plan", ANNOUNCEMENT_DENIED_MESSAGE],
  ["este plan se canceló", "este plan se canceló, ya no se pueden mandar avisos."],
  ["este plan todavía no está publicado", "este plan todavía no está publicado."],
  ["este plan ya terminó", "este plan ya terminó, ya no se pueden mandar avisos."],
  ["el aviso no puede estar vacío", ANNOUNCEMENT_EMPTY_MESSAGE],
  ["el aviso puede tener hasta", ANNOUNCEMENT_TOO_LONG_MESSAGE],
  ["ya se mandaron", ANNOUNCEMENT_LIMIT_MESSAGE],
];

export function announcementErrorMessage(sqlMessage: string | null | undefined): string {
  const text = sqlMessage ?? "";
  return SQL_MESSAGES.find(([prefix]) => text.startsWith(prefix))?.[1] ?? ANNOUNCEMENT_FAILED_MESSAGE;
}

/** The author's first name for the list, or a neutral fallback (no name yet, or a profile the reader can't see). */
export function announcementAuthorName(displayName: string | null | undefined): string {
  const first = (displayName ?? "").trim().split(/\s+/)[0];
  return first || "quien organiza";
}
