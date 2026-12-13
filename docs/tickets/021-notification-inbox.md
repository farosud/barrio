# Ticket 021 — In-app notification inbox and settings (P0b, P0 screen table)

**Status:** open, P0b  
**Branch:** `ticket/021-notification-inbox`  
**Depends on:** tickets 008, 010, 012  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Give members an in-app inbox of notices (approvals, scout invites, changes, feedback prompts) and per-type settings.

## Scope

- Inbox at `/avisos` listing the member's `notifications` rows, unread count, mark as read.
- Settings per notification type for in-app (email settings come from ticket 010; reuse them).
- Bell entry from the feed header.

## Out of scope

- Web push (ticket 024).
- Weekly digest (later).

## Acceptance criteria

- Notices created by approvals, scout invites and event changes appear in the inbox.
- Marking as read updates the unread count.
- A member only sees their own notices.

## Tests

- pgTAP: inbox RLS. Slug `faro-test-021`.
- e2e: receive a notice, open it, mark read.

## Spec references

- Section 3.10 (notifications), mockup 15.
