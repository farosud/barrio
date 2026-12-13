-- Ticket 010: finishing 002/006's safety basics - blocking a person (RLS
-- insert/delete, no security definer function needed), reports becoming
-- visible to organizers/admins of the report's own community, and the
-- unsubscribe-by-token function. Unique fixture slug ('faro-test-010d'),
-- never 'faro' or 'faro-test'.
begin;
select plan(14);

select test_helpers.create_community('faro-test-010d') as faro_id \gset

select test_helpers.create_user('safeblocker') as blocker_id \gset
select test_helpers.create_user('safeblocked') as blocked_id \gset
select test_helpers.create_user('safereporter') as reporter_id \gset
select test_helpers.create_user('safetarget') as target_id \gset
select test_helpers.create_user('safeorganizer') as organizer_id \gset
select test_helpers.create_user('safemember') as plain_member_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'blocker_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'blocked_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'reporter_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'target_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'plain_member_id'::uuid, 'member');

-- Blocking: direct RLS insert/delete, own row only.
call test_helpers.authenticate_as(:'blocker_id'::uuid);
select lives_ok(
  format($sql$insert into public.blocks (blocker_id, blocked_id) values (%L, %L)$sql$, :'blocker_id'::uuid, :'blocked_id'::uuid),
  'a member can block someone, inserting their own row'
);
select throws_ok(
  format($sql$insert into public.blocks (blocker_id, blocked_id) values (%L, %L)$sql$, :'blocked_id'::uuid, :'target_id'::uuid),
  'new row violates row-level security policy for table "blocks"',
  'a member cannot create a block attributed to someone else'
);
select throws_ok(
  format($sql$insert into public.blocks (blocker_id, blocked_id) values (%L, %L)$sql$, :'blocker_id'::uuid, :'blocker_id'::uuid),
  'new row for relation "blocks" violates check constraint "blocks_not_self"',
  'a member cannot block themself'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.blocks where blocker_id = :'blocker_id'::uuid and blocked_id = :'blocked_id'::uuid),
  1,
  'the block was recorded'
);

call test_helpers.authenticate_as(:'blocker_id'::uuid);
select lives_ok(
  format($sql$delete from public.blocks where blocker_id = %L and blocked_id = %L$sql$, :'blocker_id'::uuid, :'blocked_id'::uuid),
  'a member can unblock (delete) their own block row'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.blocks where blocker_id = :'blocker_id'::uuid and blocked_id = :'blocked_id'::uuid),
  0,
  'the block is gone after unblocking'
);

call test_helpers.authenticate_as(:'reporter_id'::uuid);
insert into public.blocks (blocker_id, blocked_id) values (:'reporter_id'::uuid, :'target_id'::uuid);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'blocker_id'::uuid);
select lives_ok(
  format($sql$delete from public.blocks where blocker_id = %L and blocked_id = %L$sql$, :'reporter_id'::uuid, :'target_id'::uuid),
  'attempting to delete someone else''s block row is not an error - RLS just matches no rows'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.blocks where blocker_id = :'reporter_id'::uuid and blocked_id = :'target_id'::uuid),
  1,
  'the other member''s block is still there - nobody else can delete it'
);

-- Reports scoped to a community become readable by that community's organizers/admins.
call test_helpers.authenticate_as(:'reporter_id'::uuid);
insert into public.reports (reporter_id, target_type, target_id, community_id, reason)
values (:'reporter_id'::uuid, 'user', :'target_id'::uuid, :'faro_id'::uuid, 'inapropiado');
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is(
  (select count(*)::int from public.reports where reporter_id = :'reporter_id'::uuid and target_id = :'target_id'::uuid),
  1,
  'an organizer of the report''s own community can read a user report filed there'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'plain_member_id'::uuid);
select is(
  (select count(*)::int from public.reports where reporter_id = :'reporter_id'::uuid and target_id = :'target_id'::uuid),
  0,
  'a plain member of the same community still cannot read someone else''s report'
);
call test_helpers.clear_authentication();

select test_helpers.create_community('faro-test-010d-other') as other_faro_id \gset
select test_helpers.create_user('safeotherorg') as other_organizer_id \gset
select test_helpers.add_membership(:'other_faro_id'::uuid, :'other_organizer_id'::uuid, 'organizer');

call test_helpers.authenticate_as(:'other_organizer_id'::uuid);
select is(
  (select count(*)::int from public.reports where reporter_id = :'reporter_id'::uuid and target_id = :'target_id'::uuid),
  0,
  'an organizer of a different community cannot read it'
);
call test_helpers.clear_authentication();

-- unsubscribe_via_token(): valid token flips the preference off; a wrong secret/token does nothing.
select is(
  public.unsubscribe_via_token(:'reporter_id'::uuid, 'reminder', 'test-secret', encode(hmac((:'reporter_id'::text || ':reminder')::bytea, 'test-secret'::bytea, 'sha256'::text), 'hex')),
  true,
  'a correctly-signed unsubscribe token flips the preference off'
);
select is(
  (select email_enabled from public.notification_preferences where user_id = :'reporter_id'::uuid and type = 'reminder'),
  false,
  'the preference row now has email_enabled = false'
);
select is(
  public.unsubscribe_via_token(:'reporter_id'::uuid, 'reminder', 'test-secret', 'wrong-token'),
  false,
  'a wrong token is rejected, not applied'
);

select * from finish();
rollback;
