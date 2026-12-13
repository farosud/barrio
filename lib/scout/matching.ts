// Ticket 012 scout matching v0: rule based, no model (brief.md/ticket 012:
// "v0 has no model: tag overlap and simple scoring, so every reason line
// is true and explainable"). Pure functions, unit tested without Docker
// (pnpm test) - the database only ever hands this module non-private
// aggregates (see lib/scout/types.ts's ScoutSignalRow), so a reason line
// built here can never contain a zone, an availability map, an agent
// summary or a social handle: those fields simply don't exist on the
// input type.
//
// supabase/migrations/20261213040002_ticket012_scout_signals.sql's
// build_scout_reason() mirrors buildScoutReason() below (same priority
// order) as a server-side check at the moment invites are actually stored
// - see create_scout_invites() for why a client's own reason text is
// never trusted.
import { EVENT_TYPE_RELATED_INTERESTS } from "@/lib/feed/ranking";
import { EVENT_TYPE_LABELS } from "@/lib/events/labels";
import type { EventType } from "@/lib/policy";
import { SCOUT_NO_SHOW_PENALTY_PER_TIER, SCOUT_PREVIEW_SIZE, SCOUT_WEEKLY_INVITE_CAP } from "./constants";
import type { ScoutCandidate, ScoutSignalRow } from "./types";

/**
 * No-shows (ticket 022) never appear in a reason line: a reason is
 * something good and true to tell the invitee ("le gusta ..."), and a
 * member's reliability is private. They only lower a candidate's rank, in
 * rankScoutSignals() below.
 */
export function buildScoutReason(
  signal: Pick<ScoutSignalRow, "interests" | "attendedTypeCount" | "availabilityFit">,
  eventType: EventType,
): string | null {
  const related = EVENT_TYPE_RELATED_INTERESTS[eventType];
  const matched = signal.interests.find((interest) => related.includes(interest)) ?? null;
  const typeLabel = EVENT_TYPE_LABELS[eventType];

  if (matched && signal.attendedTypeCount > 0) {
    return `le gusta ${matched} · fue a ${signal.attendedTypeCount} planes de ${typeLabel} en faro`;
  }
  if (matched) {
    return `le gusta ${matched}`;
  }
  if (signal.attendedTypeCount > 0) {
    return `fue a ${signal.attendedTypeCount} planes de ${typeLabel} en faro`;
  }
  if (signal.availabilityFit) {
    return "tiene disponibilidad para este horario";
  }
  return null;
}

export type RankScoutOptions = { cap?: number; limit?: number };

/**
 * Ranks raw signal rows into a scout preview (ticket 012 acceptance: "with
 * scout selected, the preview shows about 5 members with a reason each").
 * Opted-out members and anyone already at this week's cap are dropped
 * first and for good - "turned-off members ... never appear in a preview
 * and never receive an invite" - then whatever's left is ordered by how
 * strong its true reason is (a shared interest, then past attendance, then
 * availability fit alone) and capped to SCOUT_PREVIEW_SIZE.
 */
export function rankScoutSignals(
  signals: ScoutSignalRow[],
  eventType: EventType,
  options: RankScoutOptions = {},
): ScoutCandidate[] {
  const cap = options.cap ?? SCOUT_WEEKLY_INVITE_CAP;
  const limit = options.limit ?? SCOUT_PREVIEW_SIZE;
  const related = EVENT_TYPE_RELATED_INTERESTS[eventType];

  const scored = signals
    .filter((signal) => signal.scoutEnabled && signal.recentInviteCount < cap)
    .map((signal) => ({ signal, reason: buildScoutReason(signal, eventType) }))
    .filter((candidate): candidate is { signal: ScoutSignalRow; reason: string } => candidate.reason !== null)
    .map((candidate) => {
      const matched = candidate.signal.interests.some((interest) => related.includes(interest));
      const noShowTier = Math.min(Math.max(candidate.signal.recentNoShows, 0), 2);
      const score =
        (matched ? 2 : 0) +
        Math.min(candidate.signal.attendedTypeCount, 3) +
        (candidate.signal.availabilityFit ? 1 : 0) -
        noShowTier * SCOUT_NO_SHOW_PENALTY_PER_TIER;
      return { ...candidate, score };
    });

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map(({ signal, reason }) => ({
    userId: signal.userId,
    firstName: signal.firstName,
    reason,
  }));
}
