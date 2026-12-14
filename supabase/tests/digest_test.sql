-- P0G-13: weekly digest schema groundwork - profile_private.time_zone
-- (owner-only, like every other column on that table), the new
-- 'weekly_digest' notification_preferences type (in-app + push, no email,
-- RLS scoped to the owner like every other type), and the dedupe_key the
-- job relies on to send at most once per member per ISO week, however many
-- times the hourly cron runs. No new SECURITY DEFINER function is added by
-- this ticket, so there is nothing to add to security_grants_*_test.sql or
-- job_function_hardening_test.sql - see docs/tickets/p0g-13-weekly-digest.md.
-- Fixture slug 'faro-test-p0g13'.
begin;
select plan(11);

select test_helpers.create_community('faro-test-p0g13') as c_id \gset
select test_helpers.create_user('digest-owner') as owner_id \gset
select test_helpers.create_user('digest-other') as other_id \gset
select test_helpers.add_membership(:'c_id'::uuid, :'owner_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'other_id'::uuid, 'member');

-- profile_private.time_zone: nullable, no override by default (the digest
-- falls back to the community's own zone - lib/digest/zone.ts).
select is((select time_zone from public.profile_private where user_id = :'owner_id'::uuid), null, 'no profile time zone override by default');

call test_helpers.authenticate_as(:'owner_id'::uuid);

select lives_ok(
  format($sql$update public.profile_private set time_zone = 'Europe/Madrid' where user_id = %L$sql$, :'owner_id'::uuid),
  'a member can set their own time zone override'
);
select is((select time_zone from public.profile_private where user_id = :'owner_id'::uuid), 'Europe/Madrid', 'and it is saved');
select is(
  (select count(*)::int from public.profile_private where user_id = :'other_id'::uuid),
  0,
  'a member cannot read another member''s profile_private row (RLS, unchanged by this ticket)'
);

-- notification_preferences: 'weekly_digest' is now a valid type, same RLS
-- (own row only) and "missing row means on" default as every other type.
select lives_ok(
  format($sql$insert into public.notification_preferences (user_id, type, in_app_enabled) values (%L, 'weekly_digest', false)$sql$, :'owner_id'::uuid),
  'weekly_digest is accepted by the preference type check'
);
select throws_ok(
  format($sql$insert into public.notification_preferences (user_id, type, in_app_enabled) values (%L, 'weekly_digest_bogus', false)$sql$, :'owner_id'::uuid),
  'new row for relation "notification_preferences" violates check constraint "notification_preferences_type_check"',
  'an unknown preference type is still rejected'
);

call test_helpers.clear_authentication();
insert into public.notification_preferences (user_id, type, in_app_enabled) values (:'other_id'::uuid, 'weekly_digest', false);
call test_helpers.authenticate_as(:'owner_id'::uuid);

select is(
  (select count(*)::int from public.notification_preferences where user_id = :'other_id'::uuid and type = 'weekly_digest'),
  0,
  'a member cannot read another member''s weekly_digest preference row, even though it exists (RLS)'
);

-- Only the job (service role) ever writes a weekly_digest notice - no
-- insert policy on notifications exists for this type any more than for
-- any other (unchanged since ticket 010/021).
select throws_ok(
  format($sql$insert into public.notifications (user_id, type, payload) values (%L, 'weekly_digest', '{}'::jsonb)$sql$, :'owner_id'::uuid),
  'new row violates row-level security policy for table "notifications"',
  'a member cannot write their own weekly_digest notice directly - only the job (service role) can'
);

call test_helpers.clear_authentication();

-- dedupe_key: the job's own format is just text, but ticket 010's existing
-- unique index (notifications_dedupe_key_idx) is what makes "at most one
-- digest per member per ISO week" actually hold in the database, however
-- many times the hourly job runs or retries.
insert into public.notifications (user_id, type, payload, dedupe_key)
values (:'owner_id'::uuid, 'weekly_digest', '{}'::jsonb, 'weekly_digest:' || :'owner_id'::uuid || ':2026-51');

select throws_ok(
  format($sql$insert into public.notifications (user_id, type, payload, dedupe_key) values (%L, 'weekly_digest', '{}'::jsonb, %L)$sql$,
    :'owner_id'::uuid, 'weekly_digest:' || :'owner_id'::uuid || ':2026-51'),
  'duplicate key value violates unique constraint "notifications_dedupe_key_idx"',
  'the same member/week dedupe key cannot be inserted twice'
);
select is(
  (select count(*)::int from public.notifications where dedupe_key = 'weekly_digest:' || :'owner_id'::uuid || ':2026-51'),
  1,
  'so exactly one digest notice exists for that member/week'
);
select lives_ok(
  format($sql$insert into public.notifications (user_id, type, payload, dedupe_key) values (%L, 'weekly_digest', '{}'::jsonb, %L)$sql$,
    :'owner_id'::uuid, 'weekly_digest:' || :'owner_id'::uuid || ':2026-52'),
  'a different ISO week for the same member is a different notice'
);

select * from finish();
rollback;
