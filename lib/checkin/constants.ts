// Ticket 020: the check-in window. "mi entrada"'s QR and the host's
// manual check-in both open 2 hours before the plan starts and close 3
// hours after it ends, mirrored in SQL by checkin_window()
// (supabase/migrations/20261213130002_ticket020_checkin_functions.sql) -
// keep both in sync with this file.

/** The check-in window opens this many hours before the plan starts. */
export const CHECKIN_WINDOW_OPENS_BEFORE_START_HOURS = 2;

/** The check-in window closes this many hours after the plan effectively ends. */
export const CHECKIN_WINDOW_CLOSES_AFTER_END_HOURS = 3;
