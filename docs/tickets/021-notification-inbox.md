# Ticket 021 — In-app notification inbox and settings (P0b, P0 screen table)

**Status:** built, in review (PR not merged). Checked locally without Docker: typecheck, lint, unit tests and build pass. The migrations, the pgTAP file and the e2e spec have **not** been run yet - CI's db and e2e jobs are their first run.  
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

## Already covered by tickets 010 / 027

Checked against `main` (9f973ac) before building. All of this existed and was not rebuilt:

- **The table** (ticket 002, `20261212210006`): `public.notifications` - `id`, `user_id`, `type` (plain text, not an enum), `payload` jsonb, `read_at`, `created_at`.
- **RLS** (ticket 002, `20261212210007`): one policy, `notifications read own notifications` (select, `user_id = auth.uid()`). No insert, update or delete policy.
- **`dedupe_key`** (unique index) and `emailed_at` (ticket 010, `20261213070001`).
- **`notification_preferences`** (ticket 010): `user_id`, `type`, `email_enabled`, own-row RLS (select, insert, update), a check constraint with five types - `reminder`, `rsvp_confirmation`, `event_changed`, `event_cancelled`, `feedback_request`. A missing row means "on".
- **`/profile/notifications`** (ticket 010): the five email switches, `toggleNotificationPreferenceAction`, `NOTIFICATION_PREFERENCE_LABELS`.
- **Producers, all security definer SQL functions:**
  - `enqueue_due_reminders()` (010): `reminder_24h`, `reminder_2h`, `feedback_request`, each with a `dedupe_key` per RSVP.
  - `set_rsvp()` (010): `rsvp_confirmation`, `dedupe_key` per RSVP.
  - `update_plan()` (013, de-duplicated by 027): `event_changed`, `dedupe_key` `event_changed:<user>:<ics_sequence>`.
  - `cancel_plan_cascade()` (013, de-duplicated by 027; `cancel_event()` redirects to it): `event_cancelled`, `dedupe_key` `event_cancelled:<user>:<ics_sequence>`.
  - `create_scout_invites()` (012): `scout_invite`, **no** `dedupe_key`.
- **Email** (010): optional, off by default, loopback Mailpit only; unsubscribe link per type.

## Gaps found on main

1. No screen showed a member their notices.
2. Nothing could set `read_at`.
3. No unread count anywhere.
4. `decide_approval()` (ticket 007) wrote no notice - the proposer was never told.
5. `scout_invite` notices had no `dedupe_key`, and were written while the invite could still be `pending`.
6. No in-app preference, only email.

## What this PR added

**Database** (three new migrations, no existing one edited):

- `20261213140001_ticket021_inbox.sql`
  - `notification_preferences.in_app_enabled boolean not null default true`.
  - The type check constraint replaced: 010's five plus `scout_invite` and `plan_decision`.
  - `notification_preference_type(text)`: maps a notice kind to its preference type.
  - `get_inbox_notifications(p_limit integer default 50)`: the caller's own notices, newest first, minus switched-off kinds and minus scout notices whose invite is not `visible`.
  - `get_unread_notification_count()`: unread notices in that same inbox.
  - `mark_notifications_read(p_ids uuid[] default null)`: security definer; sets `read_at` only, on the caller's own unread rows only. Null marks everything unread in the inbox. Returns the number of rows marked.
  - All three granted to `authenticated` only. `notifications` still has no insert, update or delete policy.
- `20261213140002_ticket021_approval_notices.sql`: `decide_approval()` re-created (same signature, ticket 007's body unchanged) plus a notice for the proposer - `plan_approved`, `plan_declined`, `plan_changes_requested` - with a `dedupe_key` per approval.
- `20261213140003_ticket021_scout_invite_dedupe.sql`: `create_scout_invites()` re-created with `dedupe_key` `scout_invite:<event>:<user>`.

**App:**

- `/avisos` (`app/avisos/page.tsx`): the inbox, unread state, link to the plan, "marcar como leído", "marcar todos como leídos", link to settings.
- `lib/notifications/inbox.ts`: copy and link per kind, badge formatting. `lib/notifications/inbox-service.ts`: `listInbox`, `getUnreadCount` (cached per request), `markNotificationsRead`.
- Unread badge on the "vos" tab (`components/ui/bottom-tab-bar.tsx`, new optional `unreadCount`), through one shared wrapper, `components/notifications/member-tab-bar.tsx`, used by every page that shows the tab bar.
- Bell in the feed header (`components/notifications/inbox-bell.tsx`) and a "tus avisos" link in `/profile`.
- `/profile/notifications` extended into "configurar avisos": two switches per type, "en la app" and "por email".

**Notice kinds the inbox has copy for:** `reminder_24h`, `reminder_2h`, `rsvp_confirmation`, `event_changed`, `event_cancelled`, `feedback_request`, `scout_invite`, `plan_approved`, `plan_declined`, `plan_changes_requested`. An unknown kind gets generic copy and still links to its plan.

**Not changed:** `cancel_plan_cascade()`, `update_plan()`, `cancel_event()` (ticket 027), `set_rsvp()`, `enqueue_due_reminders()`, the mailer and its templates, `unsubscribe_via_token()`. Email is still off by default and loopback-only. No web push.

## Tests

- Unit (`pnpm test`): `lib/notifications/inbox.test.ts`, `preferences.test.ts`, `types.test.ts`, `components/ui/bottom-tab-bar.test.tsx`, `components/notifications/inbox-bell.test.tsx`.
- pgTAP: `supabase/tests/notification_inbox_test.sql`, 41 assertions, slug `faro-test-021` - own notices only; cannot read others'; cannot insert, update or delete; mark one / mark all set `read_at` on own rows only; `in_app_enabled` filtering and that it leaves `email_enabled` alone; approval notices and their dedupe keys; scout notice dedupe and visibility.
- e2e: `e2e/avisos.spec.ts`, 4 cases - RSVP → badge → `/avisos` → open the plan → mark read → badge gone; mark all read (including a notice whose plan no longer exists); switch a type off and on in settings; an approved proposal reaches the proposer's inbox.

## Verified

Run locally (no Docker on the build machine):

- `pnpm install --frozen-lockfile`
- `pnpm typecheck`
- `pnpm lint` - 0 errors, 1 warning that was already on `main` (`propose-form.tsx`, `<img>`)
- `pnpm test` - 42 files, 468 tests passed (416 on `main`)
- `pnpm build`

Not run: `pnpm db:reset`, `pnpm test:db`, `pnpm test:e2e`.

## Decisions for Emi

1. **In-app preference is applied when the inbox is read, not when the notice is written.** No producer function changed for it; switching a kind back on brings its notices back.
2. **One "plan decision" switch** (`plan_decision`) covers approved, declined and changes-requested, instead of separate `plan_approved` / `plan_declined` preference types. Say if you want them separate.
3. **"Request changes" also notifies the proposer** (`plan_changes_requested`), beyond the approve/decline pair the ticket named.
4. **Scout notices show only while the invite is visible** - hidden while the plan awaits approval, and gone if the invite is revoked.
5. **Opening a plan from a notice does not mark it read**; marking read is an explicit button. Say if you prefer mark-on-open.
6. **Mark-all only marks what the inbox shows**; notices of a switched-off kind stay unread.
7. **`create_scout_invites()` and `decide_approval()` were re-created** (`create or replace`, bodies otherwise unchanged). If ticket 017 or 020 also re-create either one, the later migration wins and the two need reconciling at merge.
8. **The new kinds have no email** and no "por email" switch. Adding emails for approvals or scout invites would be a separate change.
9. **`/avisos` shows the 50 newest notices**, no pagination yet, and marks no bottom tab as active.
