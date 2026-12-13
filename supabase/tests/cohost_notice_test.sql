-- P0 gap: the in-app notice when someone is made a co-host. Fixture slug 'faro-test-104'.
begin;
select plan(6);

select test_helpers.create_community('faro-test-104') as c_id \gset
select test_helpers.create_user('cnotice-host') as host_id \gset
select test_helpers.create_user('cnotice-b') as b_id \gset

select test_helpers.add_membership(:'c_id'::uuid, :'host_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'b_id'::uuid, 'member');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'c_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan con aviso', now() + interval '3 days', 10, 'published')
returning id as ev_id \gset

call test_helpers.authenticate_as(:'host_id'::uuid);
select lives_ok(
  format($sql$select public.add_event_cohost(%L::uuid, %L::uuid)$sql$, :'ev_id'::uuid, :'b_id'::uuid),
  'the host adds a co-host'
);
select lives_ok(
  format($sql$select public.add_event_cohost(%L::uuid, %L::uuid)$sql$, :'ev_id'::uuid, :'b_id'::uuid),
  'adding again is a no-op'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'b_id'::uuid);
select is(
  (select count(*)::int from public.get_inbox_notifications(50) where type = 'cohost_added'),
  1,
  'the new co-host has exactly one cohost_added notice in the inbox'
);
select is(
  (select payload ->> 'title' from public.get_inbox_notifications(50) where type = 'cohost_added'),
  'plan con aviso',
  'the notice carries the plan title'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select count(*)::int from public.get_inbox_notifications(50) where type = 'cohost_added'),
  0,
  'the host gets no notice'
);
select lives_ok(
  format($sql$select public.remove_event_cohost(%L::uuid, %L::uuid)$sql$, :'ev_id'::uuid, :'b_id'::uuid),
  'removing the co-host still works'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
