# Ticket P0G-14 — timed waitlist offers and "¿seguís yendo?"

**Status:** in review
**Branch:** `feat/waitlist-claims`
**Spec:** 3.6, 3.9 ("the waitlist offers a seat for a limited time before moving to the next person", "ask people going if they still plan to, 24h before")

## Scope

Replaces the old instant-promotion waitlist with a timed-offer model, and adds an optional
pre-plan confirmation that only fires when a waitlist exists.

1. **Timed offer on seat-open.** When a "going" seat frees up on a published plan, the earliest
   waitlisted member gets a 6-hour "lo quiero" claim window instead of being promoted outright.
   An in-app notice ("se liberó un lugar") goes out the moment the offer is created. If they claim
   it in time, they become "going". If the window lapses, that offer expires, they go to the back
   of the waitlist, and the next person in line gets their own fresh 6-hour offer - repeating until
   someone claims or the waitlist runs out.
2. **24h-before "¿seguís yendo?", only when there's a waitlist.** 24 hours before a plan starts, every
   "going" (not waitlisted) member is asked "¿seguís yendo?" (sí/no, 4 hours to answer) - but only if
   the plan actually has a nonempty waitlist at that moment. "no" frees the seat (normal cancellation,
   which triggers the offer flow above). Silence past the 4-hour window demotes "going" to "quizás"
   **only if the plan still has a waitlist at that exact moment** - otherwise nothing changes.
3. In-app only (`notifications` table), same push path as everything else - gated by
   `WEB_PUSH_ENABLED` and 23:00-08:00 quiet hours, reusing `lib/push`. Never email (see "notification
   kinds" below).
4. Hourly `GET /api/cron/waitlist` (`lib/waitlist/job.ts` → `run_waitlist_cron()`), added to
   `.github/workflows/scheduled-jobs.yml`'s hourly loop and `docs/reminders.md`'s table.
5. A cheap on-demand sync on the event detail page (`lib/waitlist/service.ts`'s `syncEventWaitlist()`,
   called from `app/c/[slug]/events/[eventId]/page.tsx`) resolves *that one plan's* offer state before
   rendering - a freshness nicety, not a correctness requirement. The hourly cron stays the source of
   truth; the confirmation-prompt timeout (point 2) is cron-only, not part of the on-demand check.
6. Updated the existing tests that assumed instant promotion (pgTAP `set_rsvp_test.sql`, Playwright
   `rsvp-feed.spec.ts`) - see "Tests" below.

## State machine

Two new tables, both RLS "read own row only" - every write goes through a SECURITY DEFINER
function, same pattern as `rsvp_checkin_tokens` (ticket 020).

```
waitlist_offers.status:            pending -> claimed | expired | cancelled
going_confirmation_prompts.status: pending -> confirmed | declined | expired_to_maybe | expired_kept
```

- **`waitlist_offers`** - one row per offer. `pending` means the 6h window is open. `claimed` means
  the member pressed "lo quiero" in time (and became "going"). `expired` means the 6h window lapsed
  unclaimed (and that person was sent to the back of the waitlist). `cancelled` means the person left
  the waitlist on their own (voy→quizás/no voy/etc.) before the offer was resolved either way, making
  it moot. A person can have several offers over their time on one waitlist (one per vacancy they
  were next in line for when it opened) - just never two `pending` ones at once, enforced by a partial
  unique index on `(rsvp_id) where status = 'pending'`.
- **`going_confirmation_prompts`** - at most one row ever per RSVP (a plain `unique(rsvp_id)`), since a
  member is only ever asked once per plan. `pending` means the 4h window is open. `confirmed` is "sí"
  (also set automatically if the member's seat frees for any other reason before they answer - the
  question is moot once they're not "going" any more). `declined` is "no". `expired_to_maybe` is a
  timeout while the plan still had a waitlist (the RSVP is moved to "maybe"). `expired_kept` is a
  timeout with no waitlist left by then (nothing changes, but the prompt still resolves so cron does
  not reprocess it forever).

### Idempotency and concurrency

Every function that touches a plan's waitlist state (`sync_event_waitlist`, `_apply_rsvp`,
`claim_waitlist_offer`, `answer_going_confirmation`, and the loops inside `run_waitlist_cron`) takes
the **same lock first**: `select * from events where id = ... for update`. That single, consistent
lock order:

- serializes two concurrent calls for the same plan (the hourly cron, the on-demand page check, and a
  live claim can never race each other into double-booking a seat), and
- can never deadlock, because nothing ever locks `events` *after* locking a `rsvps`/`waitlist_offers`/
  `going_confirmation_prompts` row for the same plan.

`sync_event_waitlist(event_id, now)` is the one place offers are created or expired. It:

1. Expires every `pending` offer past its `expires_at` (sends that person to the back of the queue -
   `waitlist_position := max(waitlist_position) + 1` - so the *next* lowest-position waitlisted member
   with no pending offer is the one who gets the next vacancy).
2. Tops up: `to_create = max_people - going_count - pending_offer_count`. For each of the next
   `to_create` free seats, offers the lowest-`waitlist_position` waitlisted member who doesn't already
   have a pending offer.

Running it twice in a row with nothing changed in between is a no-op the second time: every free seat
already has exactly one pending offer (so step 2 creates nothing), and nothing is past its deadline (so
step 1 expires nothing). This is pgTAP-tested directly (`waitlist_claims_test.sql`) and mirrored as a
pure, database-free simulation for Vitest (`lib/waitlist/rules.ts`'s `runWaitlistSyncPass`,
`lib/waitlist/rules.test.ts`).

A seat frees up for two reasons, both calling `sync_event_waitlist()` immediately (not waiting for the
hourly cron):

- `_apply_rsvp()` (factored out of `set_rsvp()`), the instant a "going" RSVP moves away from "going".
- Leaving the waitlist outright (not by claiming - `maybe`/`not_going`/`cancelled` from `waitlist`)
  cancels that person's own pending offer (now moot) and syncs immediately too, so the next person in
  line does not have to wait out someone else's abandoned window.

### Fairness: why a regular "voy" press can't cut the queue

`_apply_rsvp()` (the real RSVP state machine; `set_rsvp()` is now a two-line wrapper around it) treats
"going" requests from a currently-waitlisted member specially: without the internal
`p_bypass_waitlist_queue` flag (which only `claim_waitlist_offer()` ever passes), requesting "going"
while on the waitlist is a no-op - stays `waitlist`, same position. Promotion only ever happens through
`claim_waitlist_offer()`. Symmetrically, a brand-new "going" request from someone **not** on the
waitlist is sent to the waitlist not only when the plan is literally full, but also whenever the plan
has any nonempty waitlist at all - a seat sitting open between one offer and the next is not up for
grabs to whoever clicks fastest; it's already spoken for by the queue. `claim_waitlist_offer()`'s
bypass still never exceeds `max_people` - if the seat was somehow taken in the same instant (an
extreme race), the claim fails with a clear error and the offer is left exactly as it was (still
`pending`, unexpired), not corrupted.

### Why `_apply_rsvp` is a separate, ungranted function

`claim_waitlist_offer()` needs the exact same capacity/notification logic as `set_rsvp()`, plus the one
bypass above. Rather than a second overloaded `set_rsvp` signature (which would risk two distinct
function objects both named `set_rsvp` turning up in the grants allowlist test, or duplicating the
capacity logic by hand), the shared logic lives in `_apply_rsvp(event_id, caller, status,
bypass_waitlist_queue)`, revoked from `public`/`anon`/`authenticated` entirely (same as
`is_last_admin()`) - callable only from inside another SECURITY DEFINER function, which runs with the
function owner's privileges regardless of grants. `set_rsvp()` keeps its original name and two-argument
signature, so no existing caller (the app, the MCP server, existing tests) needs to change.

## Notification kinds (in-app only, never email)

`notifications.type` is plain text (ticket 010's decision, documented there), so two new kinds join
the existing "no switch, always shown" family (`cohost_added`, `announcement`, ...):

- `waitlist_offer` - "se liberó un lugar [...]". Links to the event page, where the "lo quiero" button
  lives (not in the notice itself - same pattern as every other actionable notice in this app:
  `/avisos` is read-mostly, the action lives on the plan).
- `going_confirmation_expired` - sent only on the silent "going" → "quizás" demotion (point 2's
  timeout path). No notice for the offer itself expiring unclaimed - the spec doesn't ask for it, and
  the person simply stops seeing the claim card.

Both are automatically in-app (and push, subject to quiet hours) and never emailed with **zero**
changes to `notification_preferences`/`notification_preference_type()`/the email job: a type that
never appears in either's fixed list defaults to "always on" for in-app/push (a missing preference row
means on) and is silently skipped by the email job (`lib/notifications/job.ts`'s `sendPendingEmails` -
an unmapped type reads as `undefined` from the preferences record, which is falsy, so it's
`skippedByPreference` and marked `emailed_at` without ever sending) - the exact mechanism `scout_invite`
already relies on.

## UI

- Event detail page (`app/c/[slug]/events/[eventId]/page.tsx`): a card for a pending offer ("se liberó
  un lugar en este plan", a deadline, "lo quiero") and a separate card for a pending confirmation
  ("¿seguís yendo?", a deadline, "sí, sigo yendo" / "no, bajo mi lugar") - plain Server Action forms
  (`lib/waitlist/actions.ts`), matching every other action on that page (cancel, report, hide) rather
  than a new client component; neither needs optimistic UI.
- `components/events/rsvp-buttons.tsx` is unchanged: "en espera ✓" already describes a waitlisted
  member correctly, and pressing "voy" again is now explicitly a no-op (see "Fairness" above) rather
  than silently correct by accident.

## Decisions / things flagged

- **An expired offer always goes to the back of the queue.** The spec says "move to the next person
  and repeat" - without demoting the person whose offer just lapsed, the very next sync would simply
  re-offer the same seat to the same person (they have no *pending* offer any more, so they'd be
  re-selected first), which contradicts "move to the next person." Demoting them is the simplest fix
  that makes that sentence literally true, and matches common waitlist etiquette (you snooze, you
  lose - but you're not removed from the list entirely).
- **A new "going" request queues behind an existing waitlist even when a seat is technically open.**
  Not explicitly in the spec, but required for the timed-offer model to mean anything: otherwise
  anyone could grab a seat mid-offer-window by pressing the regular "voy" button while the rightful
  next-in-line's 6h clock is still running.
- **Reserved seats for new members and overbooking** (both mentioned in the STATUS.md gap note) are
  out of scope - nothing in this ticket's brief asks for them, and they are independent features (a
  capacity-allocation policy, not a waitlist-timing one).
- **No notice for an offer that itself expires unclaimed.** The spec only asks for a notice when the
  offer opens and implicitly when someone is demoted to "maybe"; add one if product wants it later.
- **Hourly cron granularity.** `run_waitlist_cron` runs once an hour (GitHub Actions' free-minutes
  budget, same reasoning as `link-resync`/`reminders`). Because `set_rsvp()`/`claim_waitlist_offer()`/
  `answer_going_confirmation()` already sync the moment a seat frees or a claim/answer happens, the
  cron mostly catches drift (a raised `max_people` on edit, a missed run) rather than being the only
  path - but **a 6-hour offer or a 4-hour confirmation window can still run up to ~1 hour over its
  nominal deadline** before the next cron tick notices, since nothing else is watching the clock in
  between. This is an accepted tradeoff, not a bug - the same one `link-resync`'s "every ~6 hours"
  already accepted for this repo's other hourly jobs.

## Tests

- pgTAP (`supabase/tests/waitlist_claims_test.sql`): RLS on both new tables (own row only, no
  insert/update/delete for a member), the SECURITY DEFINER grants (`sync_event_waitlist`/
  `claim_waitlist_offer`/`answer_going_confirmation` to `authenticated` only; `_apply_rsvp`/
  `run_waitlist_cron` to nobody/`service_role` only), the partial-unique "one pending offer per rsvp"
  invariant, a claimed offer rejecting a second claim, idempotent re-running of
  `sync_event_waitlist`/`run_waitlist_cron`, the full offer → expire → next-person cycle, the 24h/4h
  confirmation cycle (including the "no waitlist, nothing happens" branch), and that a regular "voy"
  from a waitlisted member is a no-op. Also updated `supabase/tests/set_rsvp_test.sql` and
  `supabase/tests/security_grants_members_test.sql`/`sec-01-function-grants.md`.
- Vitest (`lib/waitlist/rules.test.ts`): `nextWaitlistCandidate`, `offersToCreate`,
  `isDueForGoingConfirmation`, `goingConfirmationTimeoutOutcome`, and `runWaitlistSyncPass` run twice in
  a row with the same clock proving a stable, idempotent second pass.
- Playwright (`e2e/waitlist-claims.spec.ts`): a waitlisted member receives and claims an offer; an
  unclaimed offer expiring (by moving the stored `expires_at` back via direct DB access, same pattern
  `e2e/helpers.ts` already uses for other time-based tests) moves to the next person. Updated
  `e2e/rsvp-feed.spec.ts`, which previously asserted instant promotion.
