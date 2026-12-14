// P0G-11 (spec 3.2): "3 first-week picks" - the top 3 of the member's own
// already-ranked weekly feed (lib/feed/service.ts's listWeeklyFeed()),
// which already accounts for a brand-new member with no signals yet by
// falling back to community-wide popularity (ticket 008).
import type { ScoredFeedEvent } from "@/lib/feed/types";

export const FIRST_WEEK_PICKS_COUNT = 3;

export function pickFirstWeek(
  scoredEvents: readonly ScoredFeedEvent[],
  limit: number = FIRST_WEEK_PICKS_COUNT,
): ScoredFeedEvent[] {
  return scoredEvents.slice(0, limit);
}
