// Ticket 020: pure window-boundary math, unit tested with fixed
// timestamps. Reuses ticket 009's effectiveEndAt() - a plan with no
// explicit end_at is still assumed to run FEEDBACK_DEFAULT_DURATION_HOURS
// (3h), the same default lib/feedback/window.ts already uses, rather than
// inventing a second "default duration" constant.
import { effectiveEndAt, type EventTiming } from "@/lib/feedback/window";
import { CHECKIN_WINDOW_CLOSES_AFTER_END_HOURS, CHECKIN_WINDOW_OPENS_BEFORE_START_HOURS } from "./constants";

const HOUR_MS = 60 * 60 * 1000;

export function checkinWindowOpensAt(event: EventTiming): Date {
  return new Date(new Date(event.startAt).getTime() - CHECKIN_WINDOW_OPENS_BEFORE_START_HOURS * HOUR_MS);
}

export function checkinWindowClosesAt(event: EventTiming): Date {
  return new Date(effectiveEndAt(event).getTime() + CHECKIN_WINDOW_CLOSES_AFTER_END_HOURS * HOUR_MS);
}

export type CheckinWindowState = "not_open_yet" | "open" | "closed";

/** Inclusive on both edges - exactly at open/close time, check-in is allowed. */
export function checkinWindowState(event: EventTiming, now: Date = new Date()): CheckinWindowState {
  const t = now.getTime();
  if (t < checkinWindowOpensAt(event).getTime()) return "not_open_yet";
  if (t > checkinWindowClosesAt(event).getTime()) return "closed";
  return "open";
}

export function isCheckinWindowOpen(event: EventTiming, now: Date = new Date()): boolean {
  return checkinWindowState(event, now) === "open";
}

/** UI copy for the two closed states (ticket 020 acceptance). */
export const CHECKIN_WINDOW_MESSAGES: Record<"not_open_yet" | "closed", string> = {
  not_open_yet: "el check-in abre 2 h antes del plan.",
  closed: "el check-in ya cerró.",
};
