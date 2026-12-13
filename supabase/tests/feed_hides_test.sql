-- P0 gap: feed_hides is owner-only. Fixture slug 'faro-test-102'.
begin;
select plan(6);

select test_helpers.create_community('faro-test-102') as c_id \gset
select test_helpers.create_user('hide-a') as a_id \gset
select test_helpers.create_user('hide-b') as b_id \gset
select test_helpers.add_membership(:'c_id'::uuid, :'a_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'b_id'::uuid, 'member');

call test_helpers.authenticate_as(:'a_id'::uuid);
select lives_ok(
  format($sql$insert into public.feed_hides (user_id, kind, target_id) values (%L, 'host', %L)$sql$, :'a_id'::uuid, :'b_id'::uuid),
  'a member can hide a host for themself'
);
select throws_ok(
  format($sql$insert into public.feed_hides (user_id, kind, target_id) values (%L, 'host', %L)$sql$, :'b_id'::uuid, :'a_id'::uuid),
  '42501',
  null,
  'a member cannot write a hide for someone else'
);
select throws_ok(
  format($sql$insert into public.feed_hides (user_id, kind, target_id) values (%L, 'host', %L)$sql$, :'a_id'::uuid, :'a_id'::uuid),
  '23514',
  null,
  'a member cannot hide themself as a host'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'b_id'::uuid);
select is((select count(*)::int from public.feed_hides), 0, 'another member cannot see the hide');
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'a_id'::uuid);
select is((select count(*)::int from public.feed_hides), 1, 'the owner sees their hide');
delete from public.feed_hides where kind = 'host' and target_id = :'b_id'::uuid;
select is((select count(*)::int from public.feed_hides), 0, 'the owner can undo the hide');
call test_helpers.clear_authentication();

select * from finish();
rollback;
