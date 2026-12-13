# Decision 2: drop the no-show tier from scout ranking

**Status:** in review
**Branch:** `decisions/scout-drop-no-show-tier`
**Decided by:** Emi, 13 Dec 2026 ("2- drop")

## Change

- Ticket 022 added a coarse no-show tier (0, 1 or 2+) to the scout signals, and `lib/scout/matching.ts` lowered a candidate's rank by 2 per tier. That tier is removed from scout entirely:
  - Migration `20261213240001_scout_drop_no_show_tier.sql` re-creates `_scout_signal_row()` and `get_scout_signals()` without `recent_no_show_count`. Grants are unchanged: `_scout_signal_row()` stays revoked from the API roles, and `get_scout_signals()` stays callable by `authenticated`.
  - `lib/scout` no longer reads or ranks by `recentNoShows`, and `SCOUT_NO_SHOW_PENALTY_PER_TIER` is gone.
- The no-show score itself is kept for everything else that uses it: `rsvp_no_shows`, `reliability_outcomes()`, `recent_no_show_tier()`, the no-show job and the member's own reliability card.

## Tests

- `lib/scout/matching.test.ts`: the no-show ranking cases are replaced by cases showing that identical candidates keep their order and that no signal carries a no-show field.
- `supabase/tests/reliability_test.sql`: `recent_no_show_tier()` is still checked, and two assertions check that neither scout function returns a no-show column. A member with no-shows still appears in the preview.
