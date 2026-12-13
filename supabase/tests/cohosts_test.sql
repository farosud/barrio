-- P0 gap: co-hosts. add_event_cohost / remove_event_cohost /
-- search_cohost_candidates. Fixture slug 'faro-test-101'.
begin;
select plan(14);

select test_helpers.create_community('faro-test-101') as c_id \gset
select test_helpers.create_user('cohost-host') as host_id \gset
select test_helpers.create_user('cohost-b') as b_id \gset
select test_helpers.create_user('cohost-c') as c2_id \gset
select test_helpers.create_user('cohost-out') as out_id \gset
select test_helpers.create_user('cohost-blocked') as blk_id \gset

select test_helpers.add_membership(:'c_id'::uuid, :'host_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'b_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'c2_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'blk_id'::uuid, 'member');

update public.profiles set display_name = 'Bruno Cohost' where user_id = :'b_id'::uuid;
update public.profiles set display_name = 'Carla Cohost' where user_id = :'c2_id'::uuid;
update public.profiles set display_name = 'Bloqueada Cohost' where user_id = :'blk_id'::uuid;
insert into public.blocks (blocker_id, blocked_id) values (:'host_id'::uuid, :'blk_id'::uuid);

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'c_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan con coanfitriones', now() + interval '3 days', 10, 'published')
returning id as ev_id \gset

-- A plain member who doesn't manage the plan can't add anyone.
call test_helpers.authenticate_as(:'c2_id'::uuid);
select throws_ok(
  format($sql$select public.add_event_cohost(%L::uuid, %L::uuid)$sql$, :'ev_id'::uuid, :'b_id'::uuid),
  'no podés sumar coanfitriones a este plan',
  'a member who does not manage the plan cannot add a co-host'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select count(*)::int from public.search_cohost_candidates(:'ev_id'::uuid, 'cohost')),
  2,
  'search finds the two members by name, skipping the host and the blocked member'
);
select lives_ok(
  format($sql$select public.add_event_cohost(%L::uuid, %L::uuid)$sql$, :'ev_id'::uuid, :'b_id'::uuid),
  'the host can add a member as co-host'
);
select lives_ok(
  format($sql$select public.add_event_cohost(%L::uuid, %L::uuid)$sql$, :'ev_id'::uuid, :'b_id'::uuid),
  'adding the same co-host again is a no-op'
);
select is(
  (select count(*)::int from public.search_cohost_candidates(:'ev_id'::uuid, 'cohost')),
  1,
  'a current co-host no longer shows in the search'
);
select throws_ok(
  format($sql$select public.add_event_cohost(%L::uuid, %L::uuid)$sql$, :'ev_id'::uuid, :'out_id'::uuid),
  'esa persona no es parte de la comunidad',
  'someone outside the community cannot be added'
);
select throws_ok(
  format($sql$select public.add_event_cohost(%L::uuid, %L::uuid)$sql$, :'ev_id'::uuid, :'blk_id'::uuid),
  'no podés sumar a esa persona',
  'someone with a block with the host cannot be added'
);
select throws_ok(
  format($sql$select public.add_event_cohost(%L::uuid, %L::uuid)$sql$, :'ev_id'::uuid, :'host_id'::uuid),
  'esa persona ya organiza el plan',
  'the host cannot be their own co-host'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.event_cohosts where event_id = :'ev_id'::uuid),
  1,
  'exactly one co-host row exists'
);
select ok(public.manages_event(:'ev_id'::uuid, :'b_id'::uuid), 'the new co-host manages the plan');

-- The co-host can add another co-host (same rights as the host).
call test_helpers.authenticate_as(:'b_id'::uuid);
select lives_ok(
  format($sql$select public.add_event_cohost(%L::uuid, %L::uuid)$sql$, :'ev_id'::uuid, :'c2_id'::uuid),
  'a co-host can add another co-host'
);
-- And can step down.
select lives_ok(
  format($sql$select public.remove_event_cohost(%L::uuid, %L::uuid)$sql$, :'ev_id'::uuid, :'b_id'::uuid),
  'a co-host can step down'
);
call test_helpers.clear_authentication();

select ok(not public.manages_event(:'ev_id'::uuid, :'b_id'::uuid), 'after stepping down they no longer manage the plan');

-- anon cannot call the functions at all.
select ok(
  not has_function_privilege('anon', 'public.add_event_cohost(uuid, uuid)', 'execute'),
  'anon has no execute on add_event_cohost'
);

select * from finish();
rollback;
