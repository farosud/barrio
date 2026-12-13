// Ticket 009: "hosts see aggregated results only after at least 3
// responses and 24 hours." Pure, unit tested - mirrored in SQL by
// get_feedback_aggregate() (supabase/migrations/20261213050004_ticket009_feedback_aggregate.sql).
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

/** "Todavía no hay suficientes respuestas" - the one message for every not-ready reason (too few responses, or not 24h yet), per ticket 009's own copy. */
export const FEEDBACK_NOT_READY_MESSAGE = "todavía no hay suficientes respuestas";
