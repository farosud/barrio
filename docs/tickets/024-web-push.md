# Ticket 024 — Web push notifications (P0b)

**Status:** open, P0b  
**Branch:** `ticket/024-web-push`  
**Depends on:** tickets 010, 021  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Send push notifications to members who opt in, for reminders, changes and approvals.

## Scope

- Service worker and manifest for the installable web app; permission prompt only after a clear action ("activá los avisos").
- Store push subscriptions per device; per-type push settings.
- Local dev uses locally generated VAPID keys in `.env.local` only; no hosted push service.

## Out of scope

- Native apps (P1). Email (ticket 010).

## Acceptance criteria

- A member can opt in and out; opting out removes the subscription.
- A push is sent at most once per notice.

## Tests

- Unit: payload building, idempotency.
- pgTAP: subscription RLS. Slug `faro-test-024`.
- e2e: opt in flow with a mocked push service.

## Spec references

- Section 3.10 (notifications).
