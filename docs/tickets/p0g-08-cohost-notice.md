# Ticket P0G-08 — in-app notice when someone is made a co-host

**Status:** in review
**Branch:** `feat/cohost-notice`
**Spec:** 3.6 (co-hosts)

## Scope

- Migration 20261214000004 re-creates `add_event_cohost()` (same signature, grants unchanged: authenticated only) so it also inserts a `cohost_added` notice for the new co-host. Dedupe key `cohost_added:<event>:<user>`: one notice per plan and person, even if they're removed and re-added. No notice when someone adds themselves.
- Inbox (`/avisos`) copy: "te sumaron como coanfitrión de «plan»", linking to the plan. Web push uses the same title.
- No new preference switch: it's rare and directly about the member, so it's always shown.
- No new SECURITY DEFINER function, so the grants allowlist is unchanged.

## Acceptance criteria

- `supabase/tests/cohost_notice_test.sql`: exactly one notice for the new co-host, with the plan title; none for the host; re-adding doesn't duplicate.
- `lib/notifications/inbox.test.ts` and `lib/push/payload.test.ts` cover the new kind.
