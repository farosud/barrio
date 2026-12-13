# Ticket 022 — Reliability score and no-show handling (P0b)

**Status:** in review, P0b  
**Branch:** `ticket/022-reliability-score`  
**Depends on:** tickets 009, 020  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Compute each member's reliability from attendance and no-shows, and feed it into scout matching as the missing no-show signal.

## Scope

- Attendance = checked in (ticket 020) or, where no check-in exists, going RSVP without a host-marked no-show.
- Host can mark no-shows on the guest list after the event.
- Reliability = attended / confirmed over a rolling window; hidden until enough plans.
- Plug the signal into `lib/scout/matching.ts`, which treats no-shows as neutral today.
- Shown to the member on their profile; never as a public score to others (P0b).

## Out of scope

- Host scores (P1). Penalties or bans (later).

## Acceptance criteria

- A no-show lowers the member's reliability; attendance raises it.
- Scout ranking deprioritizes members with recent no-shows.
- Other members cannot read someone's reliability.

## Tests

- Unit: score formula and rolling window with fixed timestamps.
- pgTAP: privacy of the score, no-show marking permissions. Slug `faro-test-022`.
- Unit: scout matching with the no-show signal.

## Spec references

- Section 3.9 (reliability and no-shows).

**Decided by Emi, 13 Dec 2026:** the coarse no-show tier is dropped from scout ranking. The no-show score stays for everything else.
