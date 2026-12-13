import type { RsvpStatus } from "./types";

/**
 * Mirrors submit_feedback()'s own checks (supabase/migrations/20261213050003_ticket009_submit_feedback.sql)
 * for the app layer to show a clear message before ever calling it:
 * only a "going" attendee, only once, only while the window is open.
 * There is no check-in in P0a (ticket 009's own "or checked in, once
 * check-in exists" aside), so "going" is the whole attendance signal.
 */
export function canSubmitFeedback(input: {
  rsvpStatus: RsvpStatus | null;
  alreadySubmitted: boolean;
  windowOpen: boolean;
}): boolean {
  return input.rsvpStatus === "going" && !input.alreadySubmitted && input.windowOpen;
}

/**
 * Mirrors get_feedback_aggregate()'s own authorization check - only
 * whoever manages the event (host, co-host, organizer/admin) can ask for
 * results at all; everyone else, including the event's own attendees,
 * never sees an aggregate (ticket 009: feedback is anonymous to the host,
 * not a public rating).
 */
export function canViewFeedbackAggregate(input: { managesEvent: boolean }): boolean {
  return input.managesEvent;
}
