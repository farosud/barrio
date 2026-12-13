// Ticket 022: the reliability formula, pure and unit tested with fixed
// timestamps. The database decides what each RSVP's outcome is
// (get_my_reliability_outcomes: attended / no_show, never the undecided
// ones - see reliability_outcomes() for the rules); this file turns a
// member's own outcomes into the figure they see on their profile.
//
//   reliability = attended / (attended + no-shows)  over the last 60 days
//
// Hidden until the member has RELIABILITY_MIN_COUNTED_PLANS counted plans,
// so one early miss is not a "0%". Never computed for anyone but the
// member themselves (the RPC has no user id parameter).
import { RELIABILITY_MIN_COUNTED_PLANS, RELIABILITY_WINDOW_DAYS } from "./constants";

const DAY_MS = 24 * 60 * 60 * 1000;

export type AttendanceOutcome = {
  eventId: string;
  /** When the plan ended (ISO). */
  endedAt: string;
  outcome: "attended" | "no_show";
};

export type ReliabilitySummary =
  | { visible: false; counted: number; needed: number }
  | { visible: true; counted: number; attended: number; noShows: number; percent: number };

/** Outcomes whose plan ended inside the rolling window ending at `now` (inclusive at the old edge). */
export function outcomesInWindow(outcomes: AttendanceOutcome[], now: Date = new Date()): AttendanceOutcome[] {
  const to = now.getTime();
  const from = to - RELIABILITY_WINDOW_DAYS * DAY_MS;
  return outcomes.filter((o) => {
    const t = new Date(o.endedAt).getTime();
    return t >= from && t <= to;
  });
}

export function computeReliability(outcomes: AttendanceOutcome[], now: Date = new Date()): ReliabilitySummary {
  const inWindow = outcomesInWindow(outcomes, now);
  const attended = inWindow.filter((o) => o.outcome === "attended").length;
  const noShows = inWindow.length - attended;
  const counted = inWindow.length;

  if (counted < RELIABILITY_MIN_COUNTED_PLANS) {
    return { visible: false, counted, needed: RELIABILITY_MIN_COUNTED_PLANS };
  }

  return { visible: true, counted, attended, noShows, percent: Math.round((attended / counted) * 100) };
}
