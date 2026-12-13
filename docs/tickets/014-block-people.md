# Ticket 014 — Block a person and hide content both ways (P0a gap)

**Status:** open, P0a gap found on main 9156201  
**Branch:** `ticket/014-block-people`  
**Depends on:** tickets 002, 008  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Let a member block another member, with their events, RSVPs and profile hidden from each other both ways, as the P0a scope promised.

## Scope

- "bloquear" action on a member's name (event attendees list, host line, feedback see-again list) with a confirmation.
- A "bloqueados" list on the profile to unblock.
- Enforce in the database: blocked people do not see each other's events in the feed, do not appear in each other's attendee lists, and cannot see each other's handles (already true for handles). Use the existing `blocks` table and `has_block_between()` from ticket 002.
- A block also removes any pending scout invite between the two.

## Out of scope

- Warning the host when blocked people share a small plan (later).
- Reports (ticket 010 and 021).

## Acceptance criteria

- After A blocks B, neither sees the other's hosted events in the feed or in attendee lists.
- Unblocking restores visibility.
- A member cannot block themselves.

## Tests

- pgTAP: feed and attendee visibility both ways, unblock, self-block refused. Use slug `faro-test-014`.
- Unit: visibility helpers in `lib/policy`.
- e2e: block from the attendee list, check the feed, unblock from the profile.

## Spec references

- Section 3.16 (safety and trust: blocks).
