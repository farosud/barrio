-- Waves open automatically on their open date (Emi, 13 Dec 2026).
--
-- Covers open_due_waves(): which waves it opens (scheduled, with an open
-- date that has passed), that it opens them through the same path as the
-- admin's manual open (same status, same 'wave_open' notices, same block
-- rule), idempotency, the daily limit, a creator who is no longer an admin,
-- that a manual open still works, and that only service_role can run it.
-- Fixture slugs faro-test-018-auto and faro-test-018-auto-b. All people are
-- invented.
begin;
select plan(28);

select test_helpers.create_community('faro-test-018-auto', 'faro test 018 auto') as c_id \gset
select test_helpers.create_community('faro-test-018-auto-b', 'faro test 018 auto b') as b_id \gset

select test_helpers.create_user('admin018auto') as admin_id \gset
select test_helpers.create_user('exadmin018auto') as exadmin_id \gset
select test_helpers.create_user('badmin018auto') as badmin_id \gset
select test_helpers.create_user('w1018auto') as w1_id \gset
select test_helpers.create_user('w2018auto') as w2_id \gset
select test_helpers.create_user('blocked018auto') as blocked_id \gset

update public.users set email_verified_at = now();

select test_helpers.add_membership(:'c_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'c_id'::uuid, :'exadmin_id'::uuid, 'admin');
select test_helpers.add_membership(:'b_id'::uuid, :'badmin_id'::uuid, 'admin');

insert into public.blocks (blocker_id, blocked_id) values (:'admin_id'::uuid, :'blocked_id'::uuid);

-- Community A: one wave due soon, one in the future, one without a date,
-- one that gets closed before its date.
call test_helpers.authenticate_as(:'admin_id'::uuid);
select id as due_id from public.create_wave(:'c_id'::uuid, 'auto uno', 'auto-1', 10, now() + interval '1 day') \gset
select id as future_id from public.create_wave(:'c_id'::uuid, 'auto dos', 'auto-2', 10, now() + interval '5 days') \gset
select id as nodate_id from public.create_wave(:'c_id'::uuid, 'auto tres', 'auto-3', 10, null) \gset
select id as closed_id from public.create_wave(:'c_id'::uuid, 'auto cuatro', 'auto-4', 10, now() + interval '1 day') \gset
select code as due_code from public.create_wave_invite(:'due_id'::uuid, null) \gset
select public.close_wave(:'closed_id'::uuid);
call test_helpers.clear_authentication();

-- People waiting on the due wave's link.
call test_helpers.authenticate_as(:'w1_id'::uuid);
select public.wait_for_wave(:'due_code');
call test_helpers.authenticate_as(:'w2_id'::uuid);
select public.wait_for_wave(:'due_code');
call test_helpers.authenticate_as(:'blocked_id'::uuid);
select public.wait_for_wave(:'due_code');
call test_helpers.clear_authentication();

-- Time passes: those dates are now in the past.
update public.waves set opens_at = now() - interval '1 hour' where id in (:'due_id'::uuid, :'closed_id'::uuid);

-- Privileges ----------------------------------------------------------------
select is(has_function_privilege('anon', 'public.open_due_waves(timestamptz)', 'execute'), false, 'anon cannot run the wave job');
select is(has_function_privilege('authenticated', 'public.open_due_waves(timestamptz)', 'execute'), false, 'authenticated cannot run the wave job');
select is(has_function_privilege('service_role', 'public.open_due_waves(timestamptz)', 'execute'), true, 'service_role can run the wave job');
select is(has_function_privilege('authenticated', 'public.open_wave_with_opener(uuid, uuid)', 'execute'), false, 'authenticated cannot call the shared open body directly');
select is(has_function_privilege('service_role', 'public.open_wave_with_opener(uuid, uuid)', 'execute'), false, 'service_role cannot call the shared open body directly');
select is(has_function_privilege('authenticated', 'public.open_wave(uuid)', 'execute'), true, 'admins can still open a wave by hand');

-- Not yet due ---------------------------------------------------------------
select is(public.open_due_waves(now() - interval '2 hours'), 0, 'nothing opens before the open date');
select is((select status::text from public.waves where id = :'due_id'::uuid), 'scheduled', 'the wave stays scheduled before its date');

-- Due -----------------------------------------------------------------------
select is(public.open_due_waves(now()), 1, 'the job opens the one due wave');
select is((select status::text from public.waves where id = :'due_id'::uuid), 'open', 'the due wave is open');
select ok((select opened_at is not null from public.waves where id = :'due_id'::uuid), 'opened_at is set');
select is((select status::text from public.waves where id = :'future_id'::uuid), 'scheduled', 'a wave whose date is still ahead stays scheduled');
select is((select status::text from public.waves where id = :'nodate_id'::uuid), 'scheduled', 'a wave without an open date is never opened by the job');
select is((select status::text from public.waves where id = :'closed_id'::uuid), 'closed', 'a closed wave is never reopened');

select is(
  (select count(*)::int from public.notifications where type = 'wave_open' and user_id in (:'w1_id'::uuid, :'w2_id'::uuid)),
  2,
  'each waiting person gets the wave_open notice'
);
select is(
  (select count(*)::int from public.notifications where type = 'wave_open' and user_id = :'blocked_id'::uuid),
  0,
  'someone blocked by the wave creator is not notified, as with a manual open'
);
select is(
  (select payload ->> 'invite_code' from public.notifications where type = 'wave_open' and user_id = :'w1_id'::uuid),
  :'due_code',
  'the notice carries the link the person waited on'
);
select is(
  (select count(*)::int from public.wave_waitlist where wave_id = :'due_id'::uuid and notified_at is not null),
  2,
  'the waitlist marks the notified people'
);

-- Idempotent ----------------------------------------------------------------
select is(public.open_due_waves(now()), 0, 'a second run opens nothing');
select is(
  (select count(*)::int from public.notifications where type = 'wave_open' and user_id in (:'w1_id'::uuid, :'w2_id'::uuid)),
  2,
  'and writes no second notice'
);

-- Manual open still works, and counts toward the daily limit -----------------
call test_helpers.authenticate_as(:'admin_id'::uuid);
select is(public.open_wave(:'nodate_id'::uuid), 'opened', 'an admin still opens a wave by hand');
call test_helpers.clear_authentication();

-- Community A has now opened 2 waves in 24 hours (due + nodate).
-- Two more due waves: the first fits the limit of 3, the second waits.
call test_helpers.authenticate_as(:'admin_id'::uuid);
select id as lim1_id from public.create_wave(:'c_id'::uuid, 'auto cinco', 'auto-5', 10, now() + interval '1 day') \gset
call test_helpers.clear_authentication();
update public.waves set created_at = now() - interval '3 days' where community_id = :'c_id'::uuid;
call test_helpers.authenticate_as(:'admin_id'::uuid);
select id as lim2_id from public.create_wave(:'c_id'::uuid, 'auto seis', 'auto-6', 10, now() + interval '1 day') \gset
call test_helpers.clear_authentication();
update public.waves set opens_at = now() - interval '3 hours' where id = :'lim1_id'::uuid;
update public.waves set opens_at = now() - interval '2 hours' where id = :'lim2_id'::uuid;

select is(public.open_due_waves(now()), 1, 'the job opens due waves up to the daily limit of 3');
select is((select status::text from public.waves where id = :'lim1_id'::uuid), 'open', 'the earlier due wave opened');
select is((select status::text from public.waves where id = :'lim2_id'::uuid), 'scheduled', 'the one over the limit stays scheduled for a later run');

-- A creator who is no longer an admin ---------------------------------------
call test_helpers.authenticate_as(:'exadmin_id'::uuid);
select id as ex_id from public.create_wave(:'c_id'::uuid, 'auto siete', 'auto-7', 10, now() + interval '1 day') \gset
call test_helpers.clear_authentication();
update public.waves set opens_at = now() - interval '1 hour' where id = :'ex_id'::uuid;
update public.memberships set role = 'member' where community_id = :'c_id'::uuid and user_id = :'exadmin_id'::uuid;
update public.waves set opened_at = now() - interval '2 days' where community_id = :'c_id'::uuid and opened_at is not null;

select is(public.open_due_waves(now()), 1, 'with the limit free again, the waiting due wave opens');
select is((select status::text from public.waves where id = :'ex_id'::uuid), 'scheduled', 'a due wave whose creator is no longer an admin is left for an admin');

-- Another community is independent ------------------------------------------
call test_helpers.authenticate_as(:'badmin_id'::uuid);
select id as b_wave_id from public.create_wave(:'b_id'::uuid, 'auto b', 'auto-b', 10, now() + interval '1 day') \gset
call test_helpers.clear_authentication();
update public.waves set opens_at = now() - interval '1 hour' where id = :'b_wave_id'::uuid;
select is(public.open_due_waves(now()), 1, 'a due wave in another community opens');
select is((select status::text from public.waves where id = :'b_wave_id'::uuid), 'open', 'and is open');

select * from finish();
rollback;
