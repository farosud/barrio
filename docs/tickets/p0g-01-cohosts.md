# Ticket P0G-01 — Add and remove co-hosts

**Status:** in review
**Branch:** `feat/cohosts`
**Spec:** 3.6 (co-hosts: up to 5, same rights as the host except deleting the event) and the 3.5 action matrix ("add co-hosts to own event": everyone)

## Problem

`event_cohosts`, its read policy and `manages_event()` already treat co-hosts as managers (edit, cancel, announcements, check-in), but nobody could add or remove one.

## Scope

- Migration `20261214000001_p0gap_cohosts.sql` adds three security-definer functions, granted to `authenticated` only (revoked from PUBLIC and anon):
  - `add_event_cohost`: the caller manages the plan; the plan is upcoming and pending or published; the person is an active community member, not the host, with no block with the host or caller; at most 5.
  - `remove_event_cohost`: a manager, or the co-host stepping down.
  - `search_cohost_candidates`: up to 8 members by name, for managers only.
- A "coanfitriones" card on the event page: everyone sees the list; managers search by name, add and remove; a co-host can step down.
- No notification to the new co-host yet (a new notice type; follow-up).

## Acceptance criteria

- `supabase/tests/cohosts_test.sql` (14 assertions).
