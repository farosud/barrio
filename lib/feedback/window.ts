// Ticket 009: "prompt after the event ends, open for 48 hours." Pure
// functions, unit tested without Docker - mirrored in SQL by
// event_effective_end_at()/feedback_window_is_open()
// (supabase/migrations/20261213050001_ticket009_feedback_schema.sql).
// Keep every constant below in sync with that file's comment.

/** A plan with no explicit end_at (ticket 006: optional) is assumed to run this long. */
export const FEEDBACK_DEFAULT_DURATION_HOURS = 3;

/** How long the feedback prompt stays open after the plan ends. */
export const FEEDBACK_WINDOW_HOURS = 48;

/** How long after the plan ends before the host can see aggregates at all. */
export const FEEDBACK_AGGREGATE_DELAY_HOURS = 24;

/** The minimum number of responses before the host can see aggregates. */
export const FEEDBACK_AGGREGATE_MIN_RESPONSES = 3;

const HOUR_MS = 60 * 60 * 1000;

export type EventTiming = { startAt: string; endAt: string | null };

/** When a plan is considered "over" for feedback purposes - end_at if the host set one, otherwise a default duration after it starts. */
export function effectiveEndAt(event: EventTiming): Date {
  if (event.endAt) return new Date(event.endAt);
  return new Date(new Date(event.startAt).getTime() + FEEDBACK_DEFAULT_DURATION_HOURS * HOUR_MS);
}

/** True from the moment the plan ends until FEEDBACK_WINDOW_HOURS later. */
export function isFeedbackWindowOpen(event: EventTiming, now: Date = new Date()): boolean {
  const end = effectiveEndAt(event).getTime();
  const closesAt = end + FEEDBACK_WINDOW_HOURS * HOUR_MS;
  return now.getTime() >= end && now.getTime() <= closesAt;
}
