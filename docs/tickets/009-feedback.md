# Ticket 009 — Post-event feedback

**Status:** open  
**Branch:** `ticket/009-feedback`  
**Depends on:** ticket 008  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Let attendees tell how a plan went after it ends, anonymously to the host, so hosts and recommendations improve.

## Scope

- Prompt after the event ends, open for 48 hours: 1 to 5 rating for the plan, separate rating for the host, tags, optional text, private see-again picks (mockup 07).
- Only members who RSVP'd going (or checked in, once check-in exists) can leave feedback, once per event.
- Hosts see aggregated results only after at least 3 responses and 24 hours; otherwise "todavía no hay suficientes respuestas".
- "Mis planes > pasados" list to reach pending feedback.

## Out of scope

- Live pulse during the event, host scores, reliability score and no-show handling (P1 / P0b).
- Paraphrasing feedback text with a model (later).
- Voice notes.

## Acceptance criteria

- An attendee can submit feedback within the window and cannot submit twice.
- Hosts never see individual responses, and see aggregates only after 3 responses and 24 hours (tested).
- See-again picks are private and visible to the other person only when mutual.
- Non-attendees cannot submit feedback.

## Spec references

- Section 3.9 (feedback, honesty rules), mockup 07.
