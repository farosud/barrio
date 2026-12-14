-- P0G-13: weekly digest (spec 3.10, "Monday 9:00 local", in-app + push
-- only - never email, this product has no email send path).
--
-- Two small, additive changes, no new tables and no new SECURITY DEFINER
-- function: the digest job (lib/digest/job.ts) reads/writes through plain
-- tables with the service role (same style as lib/events/resync-job.ts),
-- and builds each member's content through their own RLS - a short-lived
-- per-member JWT, reusing lib/mcp/auth.ts's mintMemberJwt/
-- createSupabaseForMember exactly as the MCP server (ticket 011) does -
-- rather than a new definer function.

-- 1. A member's own time zone override, next to ticket 002's `zones`
--    (neighbourhoods, not an IANA zone). Nullable: "local time" for the
--    digest's due-check is the community's time zone, unless the member's
--    profile has set one, in which case that wins (lib/digest/zone.ts) -
--    the same community-then-profile precedence
--    lib/push/quiet-hours.ts's own comment flags as a follow-up for
--    per-member quiet hours. No settings screen writes this yet (none of
--    P0G-13's acceptance criteria asks for one), so today every member
--    falls back to their community's zone - added so the resolution order
--    is in place rather than hard-coded to "community only". Inherits
--    ticket 002's existing own-row RLS on profile_private, like every
--    other column ticket 004 added here.
alter table public.profile_private
  add column if not exists time_zone text;

-- 2. One more notification_preferences type, in-app + push only (no email
--    column use - isEmailPreferenceType() in lib/notifications/types.ts
--    only ever checks ticket 010's original five). Default "on" like every
--    other type (a missing row means on). Extends ticket 018's check
--    (20261213200002): every type it allows stays valid.
alter table public.notification_preferences
  drop constraint if exists notification_preferences_type_check;

alter table public.notification_preferences
  add constraint notification_preferences_type_check
    check (type in (
      'reminder', 'rsvp_confirmation', 'event_changed', 'event_cancelled', 'feedback_request',
      'scout_invite', 'plan_decision',
      'announcement',
      'wave_open',
      'weekly_digest'
    ));

-- Dedupe (one digest per member per ISO week, however often the hourly
-- cron runs or retries): the job writes its one notifications row with
-- dedupe_key = 'weekly_digest:<user_id>:<iso_year>-<iso_week>' through
-- `on conflict (dedupe_key) do nothing` (ignoreDuplicates, same call
-- lib/feed/hides.ts and lib/feed/less.ts already make) - no new table or
-- index needed, ticket 010's existing notifications_dedupe_key_idx
-- (20261213070001) already makes this hold at the database level, as
-- supabase/tests/digest_test.sql checks directly.
