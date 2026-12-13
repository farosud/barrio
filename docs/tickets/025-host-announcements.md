# Ticket 025 — Host announcements to guests (P0b)

**Status:** open, P0b  
**Branch:** `ticket/025-host-announcements`  
**Depends on:** tickets 008, 021  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Let a host send a short announcement to the guests of their own event.

## Scope

- "avisar a los invitados" on the host's event: text up to 500 characters, sent to going and maybe RSVPs.
- Delivered as in-app notifications (email through ticket 010 if enabled).
- Rate limit: a few announcements per event per day.
- Guests see announcements on the event page.

## Out of scope

- Chat and direct messages (P1). Email delivery internals (ticket 010).

## Acceptance criteria

- Only the host, co-hosts and organizers can announce.
- Guests who are not going do not receive it; blocked people are excluded.
- The rate limit is enforced.

## Tests

- pgTAP: permissions, recipients, rate limit. Slug `faro-test-025`.
- e2e: host announces, guest sees it.

## Spec references

- Section 3.5 (action matrix: message guests of own event), section 2 (host tools).
