# Decision 1: Faro uses manual trusted-host promotion

**Status:** in review
**Branch:** `decisions/faro-manual-promotion`
**Decided by:** Emi, 13 Dec 2026 ("1- manual")

## Change

- `supabase/seed.sql` sets the seeded Faro community to `trusted_host_promotion = 'manual'` (ticket 026). In manual mode neither the nightly job nor "revisar ahora" promotes anyone; organizers and admins promote by hand.
- The default for every other community stays `auto`. No migration: the preview database is updated directly.

## Tests

- pgTAP `supabase/tests/faro_manual_promotion_test.sql` (3 assertions): seeded Faro is `manual`, the column default is still `auto`, and a new community is `auto`.

## Also in this PR: Emi's decisions of 13 Dec 2026, recorded in `docs/STATUS.md`

| # | Question | Decision |
|---|----------|----------|
| 1 | Trusted-host promotion for Faro | Manual (this PR) |
| 2 | Coarse no-show tier in scout ranking | Drop |
| 3 | Announcements | In-app only |
| 4 | Waves | Open automatically on their open date |
| 5 | Organizers granting organizer | OK |
| 6 | Suspension or removal | OK: no notice, and a removed host's plans are not auto-cancelled |
| 7 | Sign-out and the push subscription | Remove it |
