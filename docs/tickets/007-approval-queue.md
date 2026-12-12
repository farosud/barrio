# Ticket 007 — Approval queue

**Status:** open  
**Branch:** `ticket/007-approval-queue`  
**Depends on:** ticket 006  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Give organizers a queue of proposals that need approval, with approve, request changes, or decline.

## Scope

- Queue screen (mockup 10) listing pending proposals with proposer, role, and why approval is needed; filters by type.
- Decisions: approve (publishes), request changes (returns to proposer with a note), decline (with a note). Stored in `approvals` with reviewer and time.
- Proposer sees the status of their proposal.
- Only organizers and admins can review, enforced by `lib/policy` and RLS.
- Email to the proposer on a decision can reuse ticket 010's mail setup if it has landed; otherwise in-app status only.

## Out of scope

- AI pre-check and SLA timers (later).
- Reports queue and moderation actions beyond removing an event (P0b basic admin).
- Organizer analytics (P1).

## Acceptance criteria

- Pending proposals from members appear in the queue for Faro organizers and admins only.
- Approving publishes the event to the weekly feed; declining keeps it unpublished and records the note.
- Members and trusted hosts without organizer rights cannot see or act on the queue.
- Decisions are covered by policy and RLS tests.

## Spec references

- Section 3.6 (approval queue), section 3.5 (action matrix), mockup 10.
