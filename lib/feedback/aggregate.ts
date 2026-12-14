// Ticket 009: "hosts see aggregated results only after at least 3
// responses and 24 hours." Pure, unit tested - mirrored in SQL by
// get_feedback_aggregate() (supabase/migrations/20261213050004_ticket009_feedback_aggregate.sql).
import { formatClock, formatDay } from "@/lib/time/zone";
import { FEEDBACK_AGGREGATE_DELAY_HOURS, FEEDBACK_AGGREGATE_MIN_RESPONSES, effectiveEndAt, type EventTiming } from "./window";

const HOUR_MS = 60 * 60 * 1000;

export function isAggregateReady(input: { responseCount: number; event: EventTiming; now?: Date }): boolean {
  const now = input.now ?? new Date();
  const readyAt = effectiveEndAt(input.event).getTime() + FEEDBACK_AGGREGATE_DELAY_HOURS * HOUR_MS;
  return input.responseCount >= FEEDBACK_AGGREGATE_MIN_RESPONSES && now.getTime() >= readyAt;
}

export type FeedbackAggregate = {
  ready: boolean;
  responseCount: number | null;
  avgRating: number | null;
  avgHostRating: number | null;
  tagCounts: Record<string, number>;
};

/** "Todavía no hay suficientes respuestas" - ticket 009's own copy, kept as the start of the host's not-ready message. */
export const FEEDBACK_NOT_READY_MESSAGE = "todavía no hay suficientes respuestas";

/**
 * What the host reads while the results are still hidden: the real rules
 * (at least 3 responses, and not before 24 hours after the plan ends). It
 * deliberately never says how many responses there are so far - the database
 * hides that count on purpose (get_feedback_aggregate), so one answer can't
 * be traced back to a person.
 */
export function feedbackNotReadyMessage(event: EventTiming, timeZone: string, now: Date = new Date()): string {
  const readyAt = new Date(effectiveEndAt(event).getTime() + FEEDBACK_AGGREGATE_DELAY_HOURS * HOUR_MS);
  const rule = `se muestran con al menos ${FEEDBACK_AGGREGATE_MIN_RESPONSES} respuestas`;
  if (now.getTime() < readyAt.getTime()) {
    const day = formatDay(readyAt, timeZone, { weekday: "long", day: "numeric", month: "long" });
    return `${FEEDBACK_NOT_READY_MESSAGE}: ${rule}, y no antes del ${day} a las ${formatClock(readyAt, timeZone)}.`;
  }
  return `${FEEDBACK_NOT_READY_MESSAGE}: ${rule}.`;
}

/** The tags the guests picked, most picked first (ties alphabetical), so the host reads what stood out before what barely did. */
export function sortedTagCounts(tagCounts: Record<string, number>): [string, number][] {
  return Object.entries(tagCounts).sort(([tagA, countA], [tagB, countB]) => countB - countA || tagA.localeCompare(tagB, "es"));
}
