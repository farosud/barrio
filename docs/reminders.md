# Reminders, ICS and notifications (ticket 010)

Local only, as always: no hosted cron, no outgoing email to real people, no Resend/SES/etc.
account. Everything below runs against the local Supabase CLI stack (`pnpm db:start`).

## In-app notifications

Every reminder and notice is first a row in `public.notifications` (readable only by its own
`user_id` - see the RLS policy). The job and every write path that produces one
(`enqueue_due_reminders`, `set_rsvp`, `cancel_plan_cascade`, `update_plan`) is idempotent: each
insert carries a `dedupe_key` unique per `(rsvp, reminder kind)` (or per `(rsvp, kind,
ics_sequence)` for change/cancel notices), so running the job twice - or calling an action twice -
never creates a duplicate.

Kinds: `reminder_24h`, `reminder_2h`, `rsvp_confirmation`, `event_changed`, `event_cancelled`,
`feedback_request`. `notifications.type` is a plain `text` column, not a Postgres enum, so a
different ticket adding its own kind (e.g. ticket 012's scout invite) never needs a migration here
and can't collide with this one.

## Running the job locally

```sh
pnpm db:start          # if not already running
pnpm job:reminders      # runs scripts/job-reminders.ts via tsx
```

This calls `enqueue_due_reminders(now())` (24h/2h reminders to "going" RSVPs only - never
waitlisted - plus the post-event feedback request, reusing ticket 009's
`event_effective_end_at()`), then the optional email step (see below). There is no hosted
scheduler; run it by hand, or loop it yourself for a local "cron":

```sh
while true; do pnpm job:reminders; sleep 300; done
```

The same run also calls `mark_due_no_shows(now())` (ticket 022): it writes the automatic "ausente"
marks for going RSVPs with no check-in once a plan's check-in window has closed, but only on plans
where the host actually checked at least one person in. Idempotent, and a host's "sí vino" is never
undone by it. See the Ticket 022 entry in `docs/STATUS.md`.

It also calls `promote_trusted_hosts(now())` (ticket 026): members who meet the trusted-host rules are
promoted in every community on automatic promotion (manual communities are skipped). Idempotent; each
promotion is logged in `role_changes` as automatic. See the Ticket 026 entry in `docs/STATUS.md`.

`--now=<ISO8601>` overrides the clock, e.g. `pnpm job:reminders --now=2026-12-20T12:00:00Z` - used
by the integration test, and handy for manually walking through a scenario without waiting for
real time to pass.

## Scheduled runs on the preview (ops 01)

The preview (https://barrio-seven.vercel.app) runs the jobs on a schedule, free, with nothing beyond Vercel Hobby and GitHub Actions. Each job is an authenticated route, `GET /api/cron/<job>`, that needs `Authorization: Bearer $CRON_SECRET` (401 otherwise) and calls the same code as the `pnpm job:*` scripts. All of them are idempotent.

| Route | Does | Where it runs | How often |
|-------|------|---------------|-----------|
| `/api/cron/waves` | opens scheduled waves whose date has passed (`job:waves`) | Vercel cron | daily, 08:00 UTC (05:00 Mendoza) |
| `/api/cron/no-shows` | automatic no-show marks | Vercel cron | daily, 08:10 UTC |
| `/api/cron/promotion` | trusted-host promotion (manual communities are skipped) | Vercel cron | daily, 08:20 UTC |
| `/api/cron/reminders` | in-app reminders (24 h, 2 h), feedback requests, email send (off) | GitHub Actions `scheduled-jobs` | hourly, minute 07 |
| `/api/cron/push` | web push send (off on the preview, answers `enabled: false`) | GitHub Actions | hourly |
| `/api/cron/link-resync` | re-reads the public page of upcoming imported plans and pulls in a changed start or end time (at most 20 per run, each plan about every 6 hours) | GitHub Actions `scheduled-jobs` | hourly |
| `/api/cron/waitlist` | expires waitlist offers and "¿seguís yendo?" prompts past their 6h/4h window (advancing the waitlist / demoting to "maybe" as needed) and sends any new offer or prompt that just became due (`run_waitlist_cron`) | GitHub Actions | hourly |
| `/api/cron/digest` | the weekly digest (`job:digest`) - sends to whoever's local time is currently Monday 09:00 | GitHub Actions | hourly |
| `/api/cron/account-deletion` | permanently deletes any account whose 14-day deletion grace has passed (profile, onboarding answers, agent summary/preferences, social links, agent tokens, push subscriptions, and finally the auth user itself); RSVPs, past hosted events and feedback ratings stay, anonymized | GitHub Actions `scheduled-jobs` | hourly |
| `/api/cron/waves` and `/api/cron/no-shows` | same as the daily ones, so a wave or a no-show does not wait for the next morning | GitHub Actions | hourly |

Vercel Hobby crons run at most once a day and may start up to an hour late. `CRON_SECRET` is a sensitive Vercel env var, and Vercel sends it by itself. The routes need `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, which the preview already has.

The GitHub workflow (`.github/workflows/scheduled-jobs.yml`) calls each route with `Authorization: Bearer $CRON_SECRET` and the Vercel *Protection Bypass for Automation* header, because the preview sits behind Vercel Authentication. Both are GitHub Actions secrets (`CRON_SECRET`, `VERCEL_AUTOMATION_BYPASS_SECRET`), and the run fails if a route does not answer 200. It is hourly, not every 15 minutes, to stay inside GitHub's free minutes on a private repo (one billed minute per run, about 730 a month). Run it by hand from the Actions tab (*Run workflow*). GitHub pauses scheduled workflows after 60 days without repo activity. If the bypass secret is ever revoked in Vercel, the hourly calls get a redirect and fail.

Locally, nothing changes: run `pnpm job:reminders`, `pnpm job:push` and `pnpm job:waves` by hand. Email and web push stay off on the preview, so the `reminders` route only writes in-app notices and the `push` route answers `enabled: false`.

## Turning on local email delivery (Mailpit)

Off by default. To turn it on:

1. `supabase/config.jsonc`'s `local_smtp.smtp_port` is set to `54325` (uncommented from the CLI's
   own default) so Mailpit's SMTP intake is reachable from the host, not just its web UI.
   Confirm with `supabase status` or by checking `docker ps` for the `supabase_inbucket_*`
   container's port mapping.
2. Set `EMAIL_TO_LOCAL_MAILPIT=true` in `.env.local` (and wherever `pnpm job:reminders` runs from -
   it reads real env, not Next's `.env.local` loader, since it's a standalone script).
3. Run `pnpm job:reminders`.
4. View what would have been sent at Mailpit's web UI, `http://127.0.0.1:54324` (same catcher
   ticket 003's verification emails already use), or its API
   (`GET http://127.0.0.1:54324/api/v1/messages`).

The sender (`lib/notifications/mailer.ts`) hard-refuses any SMTP host that isn't `127.x.x.x`,
`localhost` or `::1` (`assertLoopbackSmtpHost`, unit tested) - there is no code path that can reach
a real mail server, by construction, not just by the env flag being off.

Every email a member hasn't turned off (per type, `/profile/notifications`) carries an
unsubscribe link (`/unsubscribe?u=...&type=...&s=...`, HMAC-signed, no login needed) that flips
just that one preference off.

## ICS / calendar

- Per-event download and "add to calendar": `/c/<slug>/events/<id>/calendar.ics`, plus a Google
  Calendar template link and an Apple Calendar button (the same `.ics` link - Apple Calendar has
  no separate template scheme) on the event page. Respects the same address/online-link visibility
  rules as the rest of the app (nothing new to leak).
- Cancelling a plan (`cancel_plan_cascade`) emits `METHOD:CANCEL` / `STATUS:CANCELLED` for that one
  export; a plan that's merely cancelled while still showing up in someone's private *feed*
  (below) shows `STATUS:CANCELLED` there too, under an overall `METHOD:PUBLISH` (a subscription
  feed isn't a one-off cancellation notice - see `lib/calendar/ics.ts`'s comment).
- Times are always UTC (`DTSTART`/`DTEND` with a `Z` suffix) rather than a `VTIMEZONE` block - just
  as correct for any calendar app, and Faro's fixed `America/Argentina/Mendoza` offset never
  observes DST (same call ticket 006 made for "repeat weekly").

### The private per-member feed

`/profile/calendar` lets a member generate (or rotate, or revoke) a secret feed URL -
`/calendar/<token>.ics` - of their own "going"/"maybe" RSVPs across every community. The plaintext
token is shown exactly once, right after generating it; only its sha-256 hash is ever stored
(`calendar_feed_tokens.token_hash`). Rotating overwrites the hash in place, so the old link 404s
immediately - no separate "disable" step. The feed route authenticates by token only (no session,
no cookies) through two narrow security-definer functions
(`is_calendar_feed_token_valid`/`get_calendar_feed_events`, granted to `anon`) that never return
the hash or the plaintext, mask the address/online link for a "maybe" RSVP (same going-only rule
as everywhere else), and hide any event hosted by someone the member has blocked.

## Safety: report and block

- "Reportar este plan" (ticket 006) now also records the event's `community_id`, so an
  organizer/admin of that community can read it (`reports read within managed community`); a new
  "reportar o bloquear a quien organiza" on the event page covers the person as well as the plan.
- Blocking is a direct insert/delete against `blocks` (own row only, RLS - no security definer
  function needed, the table's own `blocks_not_self` check and FKs cover everything else).
  `/profile/blocks` is the only place to see and undo a block: once blocked, the normal `events`/
  `profiles` RLS hides that person's events (and name) from the blocker too, so there's no event
  page left to find an "unblock" button on - `get_my_blocks()` deliberately bypasses that same
  hiding for the blocker's own list.

## Account deletion (spec 3.1, P0G-11)

- "eliminar mi cuenta" (`/profile/eliminar-cuenta`) only sets
  `users.deletion_requested_at` (`request_account_deletion()`) and signs the member out - nothing
  is deleted yet. While it is set the account exists exactly as before, except that
  `is_pending_deletion()` hides the profile from every other member: folded into the `profiles`
  RLS policy (covers the weekly feed's host line, the approval queue, the co-hosts list, the
  member profile page and the MCP server, since they all read `profiles` under plain RLS) and
  added explicitly to the SECURITY DEFINER functions that bypass RLS on purpose
  (`get_event_attendees`, `get_checkin_guest_list`, `get_mutual_see_again`, `get_panel_members`).
  Not touched on purpose: `get_report_queue`/`get_panel_history`/`get_removed_members` (safety and
  accountability records, 5-year retention) and the cohost/scout candidate searches - see the
  migration's own comment.
- Restoring: signing back in while still inside the 14 days calls `cancel_account_deletion()`
  automatically (`lib/auth/service.ts`'s `restoreAccountIfPending`, wired into both the
  password sign-in action and the magic-link/OAuth callback) and lands on `/account-restored` -
  "¡ey! recuperamos tu cuenta", never a silent restore, and never a confirmation step either (Emi,
  13 Dec 2026: the restore itself must be automatic). The same function backs the explicit
  "cancelar eliminación" button on the "tu cuenta se va a borrar" screen (`app/page.tsx`), reachable
  when a session is still signed in on another device/tab than the one that requested deletion.
- Hard delete: `/api/cron/account-deletion`, hourly, same shape as every other scheduled job.
  14 days after `deletion_requested_at`, `hard_delete_due_accounts()` (service role only) nulls
  feedback's free-text comment (ratings/tags stay, so `get_feedback_aggregate()` keeps working),
  deletes `profile_private`, `profiles`, `agent_tokens` and `push_subscriptions`, and hands back
  the user ids for `supabase.auth.admin.deleteUser()` (`lib/account/hard-delete-job.ts`) - the one
  step that has to happen outside SQL. Deleting `auth.users` cascades to `public.users` and from
  there to everything else still linked to it. RSVPs, past hosted events and feedback ratings
  survive, anonymized (`events.host_id`/`rsvps.user_id`/`feedback.user_id` all became
  `on delete set null` in this ticket's migration) - a past event's host line falls back to
  "alguien que ya no está en barrio" once the host's profile is gone
  (`lib/events/service.ts`/the event page). Idempotent: the due set is recomputed from
  `deletion_requested_at` every run, so a retried or doubled call never touches an account twice.
- Known gap, flagged rather than fixed here: a handful of other foreign keys into `public.users`
  (`role_changes`, `invites.created_by`, `approvals.decided_by`, `reports.reporter_id`,
  `waves.created_by`, the panel's `removed_by`/`actor_id`, `join_requests.decided_by`,
  `rsvps.checked_in_by`...) have no `on delete` action, so hard-deleting an account that ever
  created an invite, decided an approval, changed a role, or checked someone in would fail at the
  database level. See `docs/tickets/p0g-11-account-deletion.md`.

## Notification preferences

`/profile/notifications` ("configurar avisos") - up to three switches per type. A missing
preference row means all of them are "on".

- **por email** (ticket 010, `email_enabled`): five types - `reminder` covers both the 24h and 2h
  reminder; the other four match the ticket's own list: RSVP confirmation, event change,
  cancellation, feedback request. This only decides whether the optional email step fires.
- **en la app** (ticket 021, `in_app_enabled`): the same five plus `scout_invite`,
  `plan_decision` (approved, declined or changes requested on a plan the member proposed) and
  `announcement` (ticket 025, a host's announcement to the guests of a plan). These three have no
  email at all. Switching a type off hides it from the inbox and the unread count; the
  notice row is still written, so switching it back on brings the notices back.
- **push** (ticket 024, `push_enabled`): every type. Whether that kind is also pushed to the
  devices the member opted in on - see "Web push" below.

Saving one switch never changes another. One rule links two of them when a push is sent: a kind
switched off in the app is not pushed either.

## The inbox (ticket 021)

`/avisos` lists the member's own notices, newest first, with an unread badge on the "vos" tab and
on the feed's bell. It reads through `get_inbox_notifications()` /
`get_unread_notification_count()` and writes only through `mark_notifications_read()`, which sets
`read_at` on the caller's own rows and nothing else. A client still cannot insert, update or
delete a notice.

Kinds added by ticket 021: `plan_approved`, `plan_declined`, `plan_changes_requested` (written by
`decide_approval()` for the proposer). In-app only - the email job skips any kind it has no
template for, exactly as it already did for `scout_invite`.

## Host announcements (ticket 025)

A host, a co-host or an organizer/admin can write up to 500 characters to the guests of a
published plan that has not ended ("avisar a los invitados" on the event page), at most 3 times
per plan in any 24 hours. `post_event_announcement()` stores the text once in
`event_announcements` and writes one `announcement` notice per going or maybe RSVP - never the
author, a waitlisted member, a non-member, or anyone with a block with the author or the host.

The notice payload carries the announcement's id, not its text. `/avisos` and the event page both
read the text from `event_announcements` through row level security, so a block or a changed RSVP
hides it in both places. In-app only: there is no email for this kind, and the email job skips it
like every other kind it has no template for.

## Web push (ticket 024)

Off by default, like email. Nothing registers a service worker, stores a subscription or sends a
push unless `WEB_PUSH_ENABLED` is exactly `true` and the VAPID keys are set. No account with any
push provider is needed or created.

To turn it on locally:

1. `pnpm vapid:generate` - generates a VAPID key pair on this machine and writes it into
   `.env.local` only. It never prints the private key, and refuses to replace existing keys
   unless you pass `--force` (replacing them means every device has to opt in again).
2. Add `WEB_PUSH_ENABLED=true` to `.env.local` and restart `pnpm dev`.
3. Open `/profile/notifications` and press "activá los avisos". The browser asks for permission
   only then. "desactivar" removes the subscription again.
4. `pnpm job:push` (or `pnpm job:reminders`, which runs the same step last).

What the job pushes: unread notices from the last 24 hours, to every device their member opted in
on, when the kind is on both "en la app" and "push" and the inbox would show it (same scout and
announcement rules). The text is the inbox's title for that notice and nothing more.

A push is sent at most once per notice per device, however often the job runs and even if two
runs overlap: the job has to claim each (notice, device) pair in `notification_push_deliveries`
before it sends, and only one claim can succeed. A 404 or 410 from the push service deletes that
subscription. A 429 or 5xx is left for a later run, three attempts at most. Anything else is
marked failed.

Unlike email, a real push leaves the machine: it goes to the push service of your own browser's
vendor, addressed to your own browser. The job only sends to https endpoints on named hosts, and
tests never send at all (they use a fake sender).

The job scripts read the `WEB_PUSH_*` names from `.env.local` themselves, and only those names;
every other variable still comes from the real environment as described above.

## Weekly digest (P0G-13)

In-app + push only, like every other notification kind in this repo - no email. Spec 3.10: one
combined notice per member, Monday 09:00 *local*, deduped per ISO week.

"Local" is the member's community's time zone, unless their profile has set one of its own
(`profile_private.time_zone`, nullable - no settings screen writes it yet), in which case the
profile wins (`lib/digest/zone.ts`). Because members are spread across time zones, there is no
single UTC moment to fire at: `/api/cron/digest` (`pnpm job:digest` locally) runs **hourly** and
only actually sends to whoever's resolved zone currently reads Monday 09:00-09:59
(`lib/digest/due.ts`). The send still goes through the exact same 23:00-08:00 quiet-hours check
(`lib/push/quiet-hours.ts`) as every other push, even though 09:00 is never inside it, for
consistency with the rest of the send path.

Content (`lib/digest/content.ts`): up to 3 picks per community from the member's own weekly feed
(`lib/feed/service.ts`'s `listWeeklyFeed()` - the same ranking and reason lines, never
re-derived), a count of the rest, one idea from `lib/scout/ideas.ts`'s `rankIdeas()` (the same
"planes recomendados para vos" list the propose screen shows - the nearest thing this app has to
an "idea needing a host"), and a "ver la semana" link. A member in several communities gets one
notice with a section per community, not one notice each.

Dedupe: one notice per `(member, ISO week)`, via `notifications.dedupe_key =
'weekly_digest:<user_id>:<iso_year>-<iso_week>'` and the existing unique index (ticket 010) - an
hourly cron landing twice in the same due hour, or any retry, sends nothing twice. No new table,
no new SECURITY DEFINER function: the job's own reads/writes are plain table access under the
service role (same style as `lib/events/resync-job.ts`), and building one member's actual content
runs under *that member's own RLS* through a short-lived JWT minted the same way `lib/mcp/auth.ts`
already does for the MCP server (ticket 011) - reused, not a second impersonation path.

Off switch and preview: `weekly_digest` is a `notification_preferences` type like any other
(in-app + push, no email, default on) - `/profile/notifications`'s existing per-type switches
cover it with no new UI, and the same page shows a live preview of what next Monday's digest would
look like right now (`components/notifications/digest-preview.tsx`), computed on every render,
never a stored draft. Turning "en la app" off for this type is this ticket's "turn the digest off
entirely": the job checks it first and skips the member outright, rather than writing a notice
nobody will see.

```sh
pnpm job:digest                             # now
pnpm job:digest --now=2026-12-21T12:00:00Z  # a specific instant, like job:reminders
```
