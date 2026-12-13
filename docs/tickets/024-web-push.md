# Ticket 024 — Web push notifications (P0b)

**Status:** in review, P0b. Built on branch `ticket/024-web-push` (from `main` a776447). Not merged.  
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

---

## What tickets 010, 021 and 025 already covered

Web push is a third way to deliver a notice that already exists. Nothing about how notices are written changed.

- **010:** the `notifications` table and its producers (reminders, RSVP confirmation, changes, cancellations, feedback requests), each with a `dedupe_key`; `notification_preferences` with the per-type email switch; `pnpm job:reminders`.
- **021:** the inbox (`/avisos`), the per-type "en la app" switch, `notification_preference_type()`, the rule that a scout notice shows only while its invite is visible, the plan decision notices, and the inbox copy in `lib/notifications/inbox.ts`.
- **025:** the `announcement` kind, whose notice carries an id and never the text.

## What this ticket adds

### Database (two new migrations, no existing migration edited)

`20261213190001_ticket024_push_subscriptions.sql`

- **`push_subscriptions`** (`id`, `user_id`, `endpoint` unique, `p256dh`, `auth`, `user_agent`, `created_at`, `last_used_at`, `expires_at`). One row per device. Checks: the endpoint is https and at most 2048 characters; bounded key and user agent lengths.
- **RLS:** a member selects, inserts and deletes only their own rows. No update policy. No policy for organizers or admins: nobody but the owner can read an endpoint or its keys.
- **`save_push_subscription(endpoint, p256dh, auth, user_agent)`**, security definer, for signed-in members. It upserts by endpoint for the caller. This covers the one case plain RLS cannot: the same browser used by a second member (see decision 3).
- **`notification_preferences.push_enabled`** boolean, default true. The type check constraint was **not** touched: no new type was needed.

`20261213190002_ticket024_push_deliveries.sql`

- **`notification_push_deliveries`** (`notification_id`, `subscription_id`, `status`, `attempts`, `claimed_at`, `sent_at`), primary key `(notification_id, subscription_id)`, both foreign keys `on delete cascade`. RLS on with no policy, and all privileges revoked from `anon` and `authenticated`.
- **`get_pending_push_deliveries(p_limit, p_now)`**: one row per (notice, device) still to push. See "What is pushed" below.
- **`claim_push_delivery(notification_id, subscription_id)`** returns true for exactly one caller per pair.
- **`complete_push_delivery(notification_id, subscription_id, outcome)`** records `sent`, `retry`, `failed` or `gone`.
- Helpers: `push_can_read_event()`, `push_payload_uuid()`, `push_delivery_max_attempts()` (3).
- All of these are executable by the service role only.
- Read but **not re-created**: `notification_preference_type()` (021), `can_read_event_announcement()` (025), `is_member_of()`, `has_block_between()`, `manages_event()`.

### What is pushed

A notice is pending for a device when all of this holds:

- it is unread and at most 24 hours old;
- its member has a subscription that has not expired;
- the kind is on both "en la app" and "push" (a missing preference row means on);
- the inbox would show it: a scout notice only while its invite is visible, and an announcement only while the member can still read its text (no block with the author or the host, still going or maybe, still a member);
- there is no ledger row for the pair yet, or one waiting for a retry with attempts left.

### At most once per notice

The guarantee lives in the database, not in the job. The job must claim a (notice, device) pair before it sends, and the claim is an insert against the ledger's primary key. Of two runs at the same moment, one gets the row and sends; the other gets nothing. The second run of the job finds nothing to claim.

| Push service answer | What happens |
| --- | --- |
| 2xx | Marked `sent`. Never claimed again. |
| 404 or 410 | The subscription is deleted (its ledger rows go with it). This is the cleanup of expired subscriptions. |
| 429, 5xx, no answer | Marked `retry`. A later run may claim it again, up to 3 claims in total, then `failed`. |
| Anything else | Marked `failed`. Not tried again. |

If the job dies between the claim and the send, that pair stays `claimed` and is never sent. This is deliberate: "at most once" wins over "at least once", and the notice is still in the inbox.

### Sender and job (`lib/push/`)

- **`PushSender`** interface (`types.ts`). The real one (`sender.ts`) uses the `web-push` package and is created **only** when `WEB_PUSH_ENABLED` is exactly `true` and the public key, private key and subject are all set. Otherwise the job logs `web push disabled` and does nothing: no database read, no network.
- **Payload** (`payload.ts`): `{ title: "barrio", body, url, tag }`. The body is the inbox's own title for that notice (`describeNotice()`), so a push and `/avisos` say the same thing. The tag is the notice id. No notes, no reasons, no announcement text, no ids of people, no keys.
- **Link:** the plan's page (or its feedback form) when the member can read the plan; otherwise `/avisos`. Never a URL taken from the payload.
- **`pnpm job:push`** (`scripts/job-push.ts`), with `--now=<ISO8601>` like `job:reminders`. `pnpm job:reminders` also runs it as its last step. No cron, no deploy config.
- **Endpoint check** (`validation.ts`): https only, a named host, no IP literals, no localhost, no credentials, default port. Applied when a subscription is saved and again before every send, because the endpoint is a URL the job POSTs to.

### Keys

- **`pnpm vapid:generate`** (`scripts/generate-vapid-keys.ts`) generates a key pair locally and writes `WEB_PUSH_VAPID_PUBLIC_KEY`, `WEB_PUSH_VAPID_PRIVATE_KEY` and (if missing) `WEB_PUSH_SUBJECT` into `.env.local` only. It refuses to replace existing keys without `--force`, never prints the private key, and refuses to write if git does not ignore `.env.local` (`.gitignore` has `.env*`).
- `.env.example` has the four names with no values, and `WEB_PUSH_ENABLED` documented as off by default.
- The browser gets the public key from the server page as a prop. There is no `NEXT_PUBLIC_` copy.
- No key value is in the repo, the docs, the tests or this ticket.

### App

- **`/profile/notifications`**: a new card on top, "avisos en este dispositivo".
  - "activá los avisos" asks the browser for permission, registers `public/sw.js`, subscribes with the VAPID public key and stores the subscription. Nothing is asked or registered before that click.
  - "desactivar" deletes the stored subscription and unsubscribes the browser.
  - With push off in this environment: "los avisos push no están habilitados en este entorno." and nothing registers.
  - A third switch per type, "push", next to "en la app" and "por email", through the same Server Action.
- **`public/sw.js`**: `push` shows the notification; `notificationclick` opens the path from the payload (same-origin paths only). No fetch handler and no caching.
- **`app/manifest.ts`**: name "Barrio", `start_url` `/`, `display` `standalone`, colors from the design tokens, three small placeholder icons in `public/icons/`. Next links it from every page.

### Tests

Every test uses a fake sender. `vitest.setup.ts` also replaces the `web-push` package with a stub that throws if anything tries to send, so a unit test cannot reach a push service by accident.

- **Unit** (7 new files, 65 tests, plus 3 in `preferences.test.ts`): config (off by default), endpoint validation, payload (same copy as the inbox, no private text), sender (status mapping, with a throwaway key pair generated at runtime and `web-push` mocked), job (sent once, run twice, two runs at once, 410 cleanup, 429 then one send, three attempts then failed, disabled means no sender and no database), `.env.local` helpers, and the card component.
- **pgTAP** `supabase/tests/push_notifications_test.sql`: 66 assertions, slug `faro-test-024`.
- **Integration** `lib/push/job.integration.test.ts`: the job against the local stack with the fake sender (5 cases).
- **e2e** `e2e/push.spec.ts` (4 cases): opt in and out with the browser's push APIs stubbed, assets served, the per-type switch, and the disabled state.

The e2e run starts a second dev server on port 3101 with web push off, so the disabled state is tested against a real server. It needs its own build directory, so `next.config.ts` reads `NEXT_DIST_DIR` (unset everywhere else). `scripts/test-e2e.mjs` turns push on for the main server with a public key generated at runtime and no private key.

### Verified locally (no Docker on the build machine)

- `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint` (the one pre-existing warning), `pnpm test` (58 files, 636 passed; 68 new), `pnpm build`.
- `pnpm vapid:generate` run for real: wrote the names to `.env.local`, did not print the private key, and left the keys alone on a second run. The file was deleted afterwards.
- The real sender called once against a host on the reserved `.invalid` domain: `web-push` accepted the options and the failure was classified as `retry`.
- The job script with push off: logged `web push disabled` without touching the database.
- Two dev servers side by side with separate build directories: both answered; the manifest and `sw.js` were served.
- **Not run here:** `pnpm db:reset`, `pnpm test:db`, `pnpm test:e2e`. CI runs them. As a substitute, every migration was applied to an in-process Postgres (PGlite) with stand-ins for Supabase's roles and for pgTAP, and the new pgTAP file passed 66 of 66 there. That scratch harness is not in the repo and is not the real stack.

## How to try it locally

1. `pnpm db:start` and `pnpm db:reset`.
2. `pnpm vapid:generate`.
3. Add `WEB_PUSH_ENABLED=true` to `.env.local`.
4. `pnpm dev`, sign in, open `/profile/notifications` and press "activá los avisos". Use `http://localhost:3000` or `http://127.0.0.1:3000`: browsers only allow service workers on a loopback address or https.
5. Do something that writes a notice (RSVP "voy" to a plan).
6. `pnpm job:push`. The notification appears. Run it again: nothing is sent.

This contacts the browser vendor's push service (Google, Mozilla or Apple) for your own browser only. No account is needed and nothing is sent to anyone else.

## Decisions for Emi

1. **Delivery ledger table, not a `push_sent_at` column.** A member can have several devices, and each needs its own "sent" mark. The ledger's primary key is also what makes a concurrent second run harmless.
2. **At most once, even if that means zero.** A job that dies mid-send leaves that push unsent for good. The alternative (re-claim stale rows) could double-send.
3. **A shared browser moves to the last member who opted in on it.** If member A opted in, signed out, and member B opts in on the same browser, the row moves to B. Otherwise B's opt-in would fail and A's notices would keep arriving on a device B is using.
4. **Signing out does not remove the subscription.** The device keeps receiving that member's pushes until they press "desactivar" or someone else opts in there. Removing it on sign-out is a small follow-up if you want it.
5. **A kind switched off "en la app" is not pushed either**, even with its push switch on. The settings page says so.
6. **Only unread notices from the last 24 hours are pushed.** Turning push on does not replay old notices, and a notice already read in the app is not pushed.
7. **Push text is the inbox title only.** No reviewer notes, no cancellation notes, no announcement text, because a push shows on a lock screen. The plan's name is included.
8. **When the member cannot read the plan** (for example a block with the host), the push links to `/avisos` instead of the plan. `push_can_read_event()` repeats the `events` select policy for this; if that policy changes, this function must change with it.
9. **Three attempts for 429 and 5xx**, and only inside the 24 hour window.
10. **No limit on devices per member.** The endpoint check stops the job from being pointed at internal hosts, but a cap (say 10 devices) would be a cheap extra guard.
11. **The job scripts read only the `WEB_PUSH_*` names from `.env.local`.** Everything else still comes from the real environment, as before, so `job:reminders` behaves the same for email.
12. **The e2e run now starts two dev servers.** This is what lets the disabled state be tested for real. It adds some CI time, plus `NEXT_DIST_DIR` in `next.config.ts` and two lines in `tsconfig.json`, `.gitignore` and `eslint.config.mjs`.
13. **Icons are placeholders** (a dark tile with a warm dot) until there is a logo.
14. **iOS** only delivers web push to an app installed to the home screen (iOS 16.4 or later). The manifest makes that possible; it was not tested on a device.

## Merge notes

- Tickets 019 and 023 are being built in parallel. This ticket re-creates no shared function and does not touch `notification_preferences_type_check`.
- `scripts/job-reminders.ts` gains one import and one call at the end; `vitest.setup.ts`, `playwright.config.ts`, `scripts/test-e2e.mjs`, `next.config.ts` and `tsconfig.json` are shared files with small edits.
- A later ticket that adds a notice kind gets push for free. If the inbox must hide that kind in some case, add the same rule to `get_pending_push_deliveries()`.

**Decided by Emi, 13 Dec 2026:** signing out removes the current device's push subscription (it used to keep it).
