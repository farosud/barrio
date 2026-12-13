// Ticket 022: reliability and no-shows. The numbers below are mirrored in
// SQL (supabase/migrations/20261213150002_ticket022_reliability_functions.sql:
// reliability_window(), no_show_mark_window()) - keep both in sync.

/** Only attendance inside this rolling window counts (spec 3.9: it "decays back over 60 days"). */
export const RELIABILITY_WINDOW_DAYS = 60;

/** Counted plans needed before a member's own score is shown to them at all. */
export const RELIABILITY_MIN_COUNTED_PLANS = 3;

/** Hosts can mark or clear no-shows until this long after the plan ends (spec 3.9: "within 24 hours"). */
export const NO_SHOW_MARK_WINDOW_AFTER_END_HOURS = 24;
