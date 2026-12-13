# Ticket 025 — Host announcements to guests (P0b)

**Status:** in review, P0b. Built on branch `ticket/025-host-announcements` (from `main` 38a6970). Not merged.  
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

---

## What was built

### Database (`supabase/migrations/20261213170001_ticket025_announcements.sql`, new file only)

- **`event_announcements`** (`id`, `event_id`, `author_id`, `body`, `created_at`). Check constraints: 1 to 500 characters, not blank. Index on `(event_id, created_at desc)`.
- **RLS, read only.** One select policy through `can_read_event_announcement(event, author, reader)`: the reader is a member of the event's community, has no block either way with the author or with the host, and is the author, someone who manages the event (host, co-host, organizer/admin) or a guest whose RSVP is going or maybe **right now**. No insert, update or delete policy for anyone.
- **`post_event_announcement(p_event_id, p_body)`**, security definer, the only write path. It locks the event row, then checks in order: the caller is a member with no block with the host; the caller manages the event (`manages_event()`); the plan is published (cancelled and unpublished refused); the plan has not ended; the trimmed text is 1 to 500 characters; fewer than 3 announcements for that event in the last 24 hours. It returns `announcement_id`, `recipient_count` and `remaining`.
- **Recipients:** RSVPs with status going or maybe. Never waitlist, not_going or cancelled; never the author; only current members of the community; nobody with a block either way with the author or with the host.
- **Notice:** `notifications.type = 'announcement'`, payload `{ event_id, title, community_slug, announcement_id }`, `dedupe_key` `announcement:<announcement_id>:<user_id>`.
- **`event_announcements_remaining(p_event_id)`**: how many the caller can still send (0 for anyone who does not manage the event). **`event_announcement_daily_limit()`** returns 3 and is the one place the number lives in SQL.
- **`notification_preferences_type_check`** is dropped and re-added with `'announcement'` next to the seven existing types.
- Not re-created: `get_inbox_notifications()`, `notification_preference_type()` (it already maps an unknown kind to itself), `decide_approval()`, or any other existing function.

### App

- **Event page** (`app/c/[slug]/events/[eventId]/page.tsx`): an "avisos de quien organiza" card, newest first, with the author's first name, a relative time and the text. The text is rendered as plain text by React (never `dangerouslySetInnerHTML`), with line breaks kept by CSS. The card only appears when there is something to read or the viewer can send.
- **Compose form** (`components/events/announcement-form.tsx`): "avisar a los invitados", a textarea with a live `n / 500` counter, the submit button disabled when empty or over the limit, and a line saying how many announcements are left ("te quedan 2 avisos para este plan en las próximas 24 horas."). Only rendered for host, co-hosts, organizers and admins on a published plan that has not ended.
- **Server Action** (`lib/announcements/actions.ts`): validates the event id, checks `lib/policy`'s new `canAnnounce` (an alias of `canManageEvent`, like `canCheckIn`), the plan's state and the text, then calls the SQL function, which checks all of it again. Database refusals are mapped to fixed messages; unknown errors become a generic one.
- **Rules and copy** in `lib/announcements/validation.ts` (pure, unit tested); reads and the RPC wrappers in `lib/announcements/service.ts`.
- **Inbox** (`/avisos`): `aviso de quien organiza "<plan>"`, the text (shortened to 280 characters) as the second line, and a link to the event page. `lib/notifications/inbox-service.ts` reads the text from `event_announcements` with the member's own session.
- **Settings** (`/profile/notifications`): a new in-app switch, "avisos de quien organiza un plan al que vas o quizás vas". No email switch ("sin email para este aviso").

## Tests

- Unit (`pnpm test`): `lib/announcements/validation.test.ts` (trim, empty, 500 vs 501, emoji length, closed plans, remaining copy, error mapping, first name), `lib/policy/announcements.test.ts`, and new cases in `lib/notifications/inbox.test.ts` (copy, link, text never taken from the payload, hidden plan), `types.test.ts` and `preferences.test.ts` (preference mapping, in-app only).
- pgTAP: `supabase/tests/event_announcements_test.sql`, 56 assertions, slugs `faro-test-025` and `faro-test-025-b`. Host, co-host, organizer and admin can announce; a plain member, a going attendee and an organizer of another community cannot. Recipients are going and maybe only: not waitlist, not_going, the author, a non-member, or anyone blocked with the host (both directions) or with the author. Payload and dedupe key. Empty, 501 and 500 characters. The 4th in 24 hours is refused, the limit is per event, and it is allowed again once `created_at` is backdated 25 hours. Cancelled, ended and unpublished plans. RLS reads for each kind of reader, including blocks, and no direct insert, update or delete. The inbox shows the announcements and the in-app switch hides them.
- e2e: `e2e/announcements.spec.ts`, 2 cases. The host announces (counter, remaining line, plain text); the going guest sees it on the event page and in `/avisos` with a link to the plan, and can switch it off in settings. A member who does not manage the plan sees no form, and reads the announcements only after RSVPing "quizás".

## Verified

Run locally (no Docker on the build machine):

- `pnpm install --frozen-lockfile`
- `pnpm typecheck`
- `pnpm lint` - 0 errors, 1 warning that was already on `main` (`propose-form.tsx`, `<img>`)
- `pnpm test` - 49 files, 554 tests passed. 33 of them are new: 23 in the two new test files and 10 added to existing notification test files.
- `pnpm build`

**Not run:** `pnpm db:reset`, `pnpm test:db`, `pnpm test:e2e`. The migration, the pgTAP file and the e2e spec have never executed. CI's db and e2e jobs are their first run.

## Decisions for Emi

1. **The notice carries the announcement id, not the text.** The inbox and the event page both read the text from `event_announcements` through RLS. So a block, or a guest changing to "no voy", hides the text everywhere at once; the notice line itself stays ("aviso de quien organiza …") without the text. The alternative was a preview copied into the payload, which would stay readable after a block.
2. **In-app only, no email.** An announcement email does not fit ticket 010's mailer cleanly: its templates take only a title and a start time, and adding the text would mean re-creating `get_pending_notification_emails()` and `unsubscribe_via_token()` and widening the five-type email list that the mailer tests pin. The mailer already skips a kind it has no preference for, so an announcement is never emailed. Say if you want the email; it would be its own small change.
3. **Rate limit: 3 per event per rolling 24 hours, counted per event, not per author.** A host and a co-host share the 3. No separate per-author limit.
4. **Only published plans that have not ended.** Cancelled, pending and rejected plans are refused; a plan counts as ended at `end_at`, or 3 hours after `start_at` when there is none (ticket 009's rule). Announcing during the plan is allowed. Say if hosts should be able to write after it ends ("alguien se olvidó una campera").
5. **Who reads on the event page: going and maybe guests, and whoever manages the plan.** A guest who RSVPs later also sees earlier announcements; a guest who leaves stops seeing them. Waitlisted members do not read them.
6. **Blocks:** a guest with a block either way with the author **or** with the host neither receives nor reads the announcement. An organizer who has a block with the host cannot announce on that plan (the plan is hidden from them anyway).
7. **Announcements cannot be edited or deleted** in this ticket, by anyone. Reporting one goes through the existing "reportar este plan" / report-a-person paths.
8. **The preference check constraint was replaced** (drop and add) with the eight values. If ticket 019 or 022 also replaces it, the later migration wins and the two lists need merging.
9. **Length is counted in characters as Postgres counts them** (an emoji is 1), in the form and in SQL.
10. **The event page lists the 20 newest announcements**, no pagination.

**Decided by Emi, 13 Dec 2026:** announcements stay in-app only.
