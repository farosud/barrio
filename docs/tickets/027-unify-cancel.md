# Ticket 027 — One cancel path (follow-up to 010 and 013)

**Status:** built on main a759cdf  
**Branch:** `ticket/027-unify-cancel`  
**Depends on:** tickets 010 and 013 (both merged)  
**Rule:** Open a PR from the ticket branch. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Ticket 010 and ticket 013 each added a way to cancel and change a plan. 013's is the one the UI uses (full edit screen, RSVP and scout-invite cascade). Make it the only one, and keep what 010 did well: calendar sequence bumps and de-duplicated notices.

## Scope

- `cancel_plan_cascade()` also bumps `events.ics_sequence` and writes its notices with a `dedupe_key` (`event_cancelled:<user>:<sequence>`).
- `update_plan()` bumps `ics_sequence` on a real change, and writes `event_changed` notices with a `dedupe_key`. Resubmitting identical values does nothing.
- 010's `cancel_event(uuid)` becomes a one-line redirect to `cancel_plan_cascade(id, null)`. 010's `reschedule_event()` is dropped (nothing calls it).
- Remove the leftover TypeScript callers: `lib/events/manage.ts` and `lib/events/manage-actions.ts`.
- Migrations `20261213100001` to `20261213100003`. No old migration is edited.

## Out of scope

- Email delivery of the notices (ticket 010's reminder queue is unchanged).
- Series editing.

## Acceptance criteria

- One cancel path in the app: the event page's cancel form calls `cancel_plan_cascade()`.
- Cancelling bumps `ics_sequence`, cancels RSVPs, revokes scout invites, and writes one in-app notice per person.
- Editing bumps `ics_sequence` once per real change; a no-op resubmit sends nothing.
- pgTAP covers all of the above with a `faro-test-027` fixture.
