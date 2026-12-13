-- Ticket 010: schema for reminders/notifications, the private ICS feed,
-- notification preferences, and finishing the safety basics (block,
-- report-a-person) that 002/006 started.
--
-- notifications gets two small additions rather than a new table: a
-- `dedupe_key` (one per (rsvp, reminder kind) - see enqueue_due_reminders in
-- 20261213070004) so the job is idempotent, and `emailed_at` so the
-- separate, optional email step (lib/notifications/mailer.ts) knows what it
-- already attempted without a second table.
alter table public.notifications
  add column dedupe_key text,
  add column emailed_at timestamptz;

-- No WHERE clause, even though dedupe_key is nullable: a plain unique
-- index already allows unlimited NULLs (Postgres never treats NULL = NULL
-- as a conflict) while still being directly inferrable by every
-- `on conflict (dedupe_key)` below - a partial index would need the exact
-- same WHERE repeated on every one of those to be inferred at all.
create unique index notifications_dedupe_key_idx on public.notifications (dedupe_key);

-- SEQUENCE for the ICS feed (RFC 5545): bumped on cancel_event/reschedule_event
-- (20261213070004) so calendar apps apply an update instead of ignoring a
-- same-UID VEVENT they already have.
alter table public.events add column ics_sequence integer not null default 0;

-- Reports need a community to be "visible to organizers/admins of that
-- community" (ticket 010) - ticket 006's reports (target_type = 'event')
-- didn't record one, since the only reader at the time was the reporter
-- themself. Nullable so old rows stay valid; new report flows always set it.
alter table public.reports add column community_id uuid references public.communities (id);

drop policy "reports insert own report" on public.reports;

create policy "reports insert own report"
  on public.reports for insert
  to authenticated
  with check (
    reporter_id = auth.uid()
    and (community_id is null or public.is_member_of(community_id, auth.uid()))
  );

create policy "reports read within managed community"
  on public.reports for select
  to authenticated
  using (community_id is not null and public.is_organizer_or_admin(community_id, auth.uid()));

-- blocks: ticket 002 only ever shipped the table, has_block_between() and the
-- read policy - nothing let a member actually create one. blocker_id = own
-- row is the only invariant (blocks_not_self, the FK, already exist), so a
-- direct policy is enough; no security definer function needed here.
create policy "blocks insert own block"
  on public.blocks for insert
  to authenticated
  with check (blocker_id = auth.uid());

create policy "blocks delete own block"
  on public.blocks for delete
  to authenticated
  using (blocker_id = auth.uid());

-- Per-type email preference. In-app notifications (the `notifications`
-- table itself) are always on and never gated by this - only whether the
-- separate email step also fires. No row for a given type means "on": the
-- app and the mailer both treat a missing row as enabled, so a member who
-- never visits /profile/notifications still gets reminders by default.
create table public.notification_preferences (
  user_id uuid not null references public.users (id) on delete cascade,
  type text not null,
  email_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, type),
  constraint notification_preferences_type_check
    check (type in ('reminder', 'rsvp_confirmation', 'event_changed', 'event_cancelled', 'feedback_request'))
);

alter table public.notification_preferences enable row level security;

create policy "notification_preferences read own row"
  on public.notification_preferences for select
  to authenticated
  using (user_id = auth.uid());

create policy "notification_preferences insert own row"
  on public.notification_preferences for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "notification_preferences update own row"
  on public.notification_preferences for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- The private per-member ICS feed token. Only ever the sha-256 hash is
-- stored - the plaintext is returned once, by lib/calendar (rotate), and
-- never written anywhere. One row per member; rotating overwrites the hash
-- in place (the old plaintext stops matching immediately), revoking just
-- stamps revoked_at (the feed route checks it). No per-row invariant beyond
-- ownership, so plain RLS (no security definer function) is enough for the
-- owner-side read/write; the feed route itself authenticates by token only
-- and goes through a dedicated security definer function instead (see
-- 20261213070002) since it has no session at all.
create table public.calendar_feed_tokens (
  user_id uuid primary key references public.users (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

alter table public.calendar_feed_tokens enable row level security;

create policy "calendar_feed_tokens read own row"
  on public.calendar_feed_tokens for select
  to authenticated
  using (user_id = auth.uid());

create policy "calendar_feed_tokens insert own row"
  on public.calendar_feed_tokens for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "calendar_feed_tokens update own row"
  on public.calendar_feed_tokens for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
