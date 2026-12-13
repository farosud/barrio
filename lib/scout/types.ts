import type { EventType } from "@/lib/policy";

export type { EventType };

/**
 * A scout candidate's raw signals, as returned by the database's
 * get_scout_signals() (security definer - see
 * supabase/migrations/20261213040002_ticket012_scout_signals.sql). Every
 * field here is safe to compute a reason line from: interests are a public
 * profile field, the rest are aggregates/booleans the database derived
 * from private data without ever handing the private data itself back.
 * Nothing here is a zone, an availability map, an agent summary or a
 * social handle - by construction, not by filtering.
 */
export type ScoutSignalRow = {
  userId: string;
  firstName: string;
  interests: string[];
  attendedTypeCount: number;
  availabilityFit: boolean;
  recentInviteCount: number;
  scoutEnabled: boolean;
  /**
   * Ticket 022: 0, 1 or 2 (two or more) of the candidate's active no-shows
   * in the last 60 days. Ranking input only - never shown, never in a
   * reason line.
   */
  recentNoShows: number;
};

/** One ranked row for the scout preview (ticket 012). */
export type ScoutCandidate = {
  userId: string;
  firstName: string;
  reason: string;
};
