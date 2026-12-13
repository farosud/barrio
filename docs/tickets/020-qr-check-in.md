# Ticket 020 — QR check-in and attendance (P0b)

**Status:** in review, P0b  
**Branch:** `ticket/020-qr-check-in`  
**Depends on:** tickets 008, 009  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Record who actually attended a plan: each going RSVP gets a QR, hosts scan it or check in by name.

## Scope

- A signed QR per going RSVP, shown in the app ("mi entrada").
- Host scanner in the browser camera; manual check-in by name from the guest list.
- Check-ins are idempotent: scanning twice records one.
- Store `checked_in_at` on the RSVP. Feeds ticket 022 (reliability).

## Out of scope

- Apple and Google Wallet passes (P2).
- Offline sync beyond a simple retry queue (later).

## Acceptance criteria

- A host can check in a going RSVP by QR or by name; other members cannot.
- A QR from another event or a tampered QR is refused.
- Scanning twice does not create duplicates.

## Tests

- Unit: QR signing and verification.
- pgTAP: check-in permissions and idempotency. Slug `faro-test-020`.
- e2e: manual check-in from the guest list.

## Spec references

- Section 3.6 (check-in), section 2 (host tools).
