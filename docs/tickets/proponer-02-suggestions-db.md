# proponer-02: suggestion tables, RLS and definer functions

PM ticket BPB-42. Spec section 9 and section 12 PR 2.

## Scope
- Migration `20261214230001_proponer_suggestions.sql`: `venues`, `plan_suggestions` (unique content key `(community_id, template_id, venue_id)`, nulls not distinct), `suggestion_interest` (iría), `suggestion_events`, and `events.source_suggestion_id` (composite FK with `community_id`, so a plan can only point at its own community's suggestion; deleting the suggestion only clears the link).
- RLS: venues read-only for signed-in users; suggestions readable by active members; interest and card events are own-rows only (interest insert also needs a verified email and membership; no updates; `notified_event_id` is job-only).
- SECURITY DEFINER, authenticated only (revoked from PUBLIC and anon, added to the allowlist test): `deal_suggestions` (idempotent batch upsert, max 30, unknown or retired venues skipped), `get_suggestion_interest_counts` (counts only; a lone other person's tap shows as 0), `get_suggestion_interest_for_host` (D3 default: a count of invitable people, no names; only for roles that can propose that type).
- `supabase/seed.sql`: the 17 invented "(demo)" venues from `lib/suggestions/seed/venues.json`.

## Acceptance
`supabase/tests/plan_suggestions_test.sql` (34 assertions) plus the definer allowlist.
