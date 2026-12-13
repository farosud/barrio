// Scouted invites a single member can receive per week, across every event
// (ticket 012: "open: weekly cap per member, start at 2"). The one place
// this number lives in TypeScript - mirrored in SQL by
// scout_weekly_invite_cap() (supabase/migrations/20261213040001_ticket012_event_invites_status.sql).
// Keep both at 2.
export const SCOUT_WEEKLY_INVITE_CAP = 2;

/** "About 5" suggested members on the scout preview (ticket 012, mockup: the clickable prototype's scoutList()). */
export const SCOUT_PREVIEW_SIZE = 5;

/**
 * Ticket 022: how much each tier of recent no-shows (0, 1, or 2+) lowers a
 * candidate's rank. Deliberately a ranking nudge, not a filter: a member
 * with a no-show stays in the preview, just below comparable candidates
 * (the strongest possible signal score is 6, so two no-shows can push a
 * strong candidate under a mild one, never out of the list).
 */
export const SCOUT_NO_SHOW_PENALTY_PER_TIER = 2;
