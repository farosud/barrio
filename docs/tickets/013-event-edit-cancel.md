# Ticket 013 — Edit and cancel a proposed event (P0a gap)

**Status:** open, P0a gap found on main 9156201  
**Branch:** `ticket/013-event-edit-cancel`  
**Depends on:** tickets 006, 007, 008  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Let a host (and organizers/admins) edit or cancel a plan they proposed, including one copy of a weekly repeat, so mistakes and changes don't need a new proposal.

## Scope

- On the event page, "editar plan" and "cancelar plan" for the host, co-hosts, organizers and admins (decided in `lib/policy`).
- Edit title, description, date and time, place or online link, max people, cover of the event type is not editable after publishing. Changing type re-evaluates the permission outcome in `lib/policy`.
- Editing one copy of a weekly repeat changes only that copy (approved decision).
- Cancel asks for confirmation and an optional note, marks the event `cancelled`, and cancels its RSVPs.
- All writes go through one SQL function per action, like tickets 006 to 008, which re-checks the caller.
- Hooks for notices: write an in-app `notifications` row for going RSVPs on change or cancellation; the email itself is ticket 010's job.

## Out of scope

- Series editing (P1). Payments refunds (P2).
- Sending email (ticket 010).

## Acceptance criteria

- A host can edit and cancel their own event; a plain member who is not the host cannot.
- Editing one repeat copy leaves the other copies unchanged.
- Cancelling an event cancels its RSVPs and it disappears from the feed; the event page shows "cancelado".
- Lowering max people below the going count is refused with a short message.

## Tests

- Unit: `lib/policy` checks for who may edit or cancel.
- pgTAP: SQL function permissions, repeat-copy isolation, RSVP cancellation. Never use the `faro` slug; use `faro-test-013`.
- e2e: host edits a plan, then cancels it.

## Spec references

- Section 3.6 (events, cancellations), section 3.5 (roles).
