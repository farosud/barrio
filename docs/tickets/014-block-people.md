# Ticket 014 — Block a person and hide content both ways (P0a gap)

**Status:** PR opened from `ticket/014-016-safety-conduct` (built together with ticket 016 per Emi's note that 016 depends on 014). Not merged.  
**Branch:** `ticket/014-016-safety-conduct`  
**Depends on:** tickets 002, 008 (and ticket 010, already shipped most of the plumbing - see below)  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Already covered by ticket 010

Ticket 010 (merged to `main`) shipped most of this ticket's foundation before this branch started:
- `blocks` table, `blocks_not_self`, `has_block_between()` (ticket 002), and the insert/delete RLS policies for blocking/unblocking own-row (ticket 010).
- `/profile/blocks` - the list + "desbloquear" button, via `get_my_blocks()`.
- `has_block_between()` baked into the `events` select policy (ticket 002/008) - the feed and attendee lists were already hidden both ways by construction, no extra filtering needed in `lib/feed`.
- `get_event_attendees()` (ticket 009/010) already excludes a blocked person both ways.
- A single "reportar o bloquear a quien organiza" block on the event page's host line (one-click, no confirmation).
- `get_scout_signals()`/`create_scout_invites()` (ticket 012) already skip a blocked candidate for **new** invites.

## Gaps this PR closes

- No confirmation step before blocking anywhere (one click). Added `components/safety/block-confirm.tsx` (a `<details>` disclosure, same pattern as ticket 013's cancel confirmation) everywhere "bloquear" appears.
- No "bloquear" on the attendee list (there was no attendee list UI at all outside the feedback form's "see again" picker) or on a member's own profile page. Added an attendee list to the event page and a new minimal member profile page (`/c/[slug]/members/[userId]`), both wired to block + report.
- No "bloquear" from feedback's "see again" picker - added a link from there to the new member profile page.
- Blocking was a direct `blocks` insert, which had no way to cancel an existing scout invite between the two. Added `block_user()` (security definer), which inserts the block and revokes any pending/visible `event_invites` row between the two, in either direction.
- Self-block was already refused at the DB level (`blocks_not_self`), but only surfaced as a raw constraint error if ever reached directly. `block_user()` checks it first with a friendly message; `canBlockUser()` (`lib/policy/visibility.ts`) mirrors the same rule in TypeScript so the UI never shows a "bloquear" action on yourself.
- No test coverage that MCP reads (`get_week`, `get_event`, `list_my_rsvps`) respect a block - verified they do, by construction (every MCP tool runs through the calling member's own RLS-scoped client, `lib/mcp/tools.ts`), and added a dedicated integration test (`lib/mcp/mcp.integration.test.ts`) proving it against the real route handler and a real `block_user()` call.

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

- pgTAP (`block_user_test.sql`, slug `faro-test-014`): self-block refused with a friendly error, idempotent, feed/attendee visibility both ways, unblock restores it, scout invite cancellation in both directions.
- Unit: `canBlockUser` (`lib/policy/visibility.test.ts`).
- Integration: `lib/mcp/mcp.integration.test.ts` - a blocked host's plan disappears from `get_week`/`get_event`/`list_my_rsvps`.
- e2e (`e2e/safety.spec.ts`): block from the attendee list, check the feed, unblock from the profile.

## Spec references

- Section 3.16 (safety and trust: blocks).
