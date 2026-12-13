# Ticket 019 — Join requests (P0b)

**Status:** open, P0b  
**Branch:** `ticket/019-join-requests`  
**Depends on:** tickets 003, 017  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Let people ask to join a community whose access mode is request, and let organizers approve or reject.

## Scope

- Join request form: why, how you know the community.
- Organizer list of pending requests: approve, reject, or ask a question (in-app message row).
- An invalid or expired invite link offers the join-request option when the community allows requests.
- Approving creates the membership.

## Out of scope

- Auto-approve rules by referral (later).
- Community discovery (P2).

## Acceptance criteria

- A request-mode community accepts requests; invite-only refuses them.
- Approving adds the member; rejecting does not.
- Only organizers and admins see and decide requests.

## Tests

- pgTAP: request creation, decisions, permissions. Slug `faro-test-019`.
- e2e: request, approve, member lands in the community.

## Spec references

- Section 3.4 (join requests).
