// Ticket 022: which phase of a plan's attendance record a host is in.
// Mirrors checkin_window() and no_show_mark_window() in SQL; the database
// is the authority - this only decides which buttons the check-in screen
// shows. Pure, unit tested with fixed timestamps.
import { effectiveEndAt, type EventTiming } from "@/lib/feedback/window";
import { checkinWindowClosesAt } from "@/lib/checkin/window";
import { NO_SHOW_MARK_WINDOW_AFTER_END_HOURS } from "./constants";

const HOUR_MS = 60 * 60 * 1000;

/** The host's no-show marking and check-in undo stop here. */
export function noShowMarkWindowClosesAt(event: EventTiming): Date {
  return new Date(effectiveEndAt(event).getTime() + NO_SHOW_MARK_WINDOW_AFTER_END_HOURS * HOUR_MS);
}

/**
 * check_in: check-in is still open or has not opened yet (scanner and
 *           "check-in" buttons).
 * marking:  check-in closed, hosts can still mark/clear no-shows.
 * frozen:   the attendance record is final.
 * Inclusive on the closing edges, like the SQL ranges.
 */
export type AttendancePhase = "check_in" | "marking" | "frozen";

export function attendancePhase(event: EventTiming, now: Date = new Date()): AttendancePhase {
  const t = now.getTime();
  if (t <= checkinWindowClosesAt(event).getTime()) return "check_in";
  if (t <= noShowMarkWindowClosesAt(event).getTime()) return "marking";
  return "frozen";
}
