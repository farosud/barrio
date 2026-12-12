-- Ticket 002 acceptance criteria: a member of one community cannot read
-- another community's events or memberships.
begin;
select plan(6);

select test_helpers.create_user('alice') as alice_id \gset
select test_helpers.create_user('bob') as bob_id \gset
select test_helpers.create_community('faro-test') as faro_id \gset
select test_helpers.create_community('otra') as otra_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'alice_id'::uuid, 'member');
select test_helpers.add_membership(:'otra_id'::uuid, :'bob_id'::uuid, 'member');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'alice_id'::uuid, 'casual_meetup', 'asado en faro', now() + interval '2 days', 20, 'published')
returning id as faro_event_id \gset

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'otra_id'::uuid, :'bob_id'::uuid, 'casual_meetup', 'asado en otra', now() + interval '2 days', 20, 'published')
returning id as otra_event_id \gset

call test_helpers.authenticate_as(:'alice_id'::uuid);

select is(
  (select count(*)::int from public.communities),
  1,
  'alice sees only the community she belongs to'
);

select is(
  (select count(*)::int from public.events where id = :'faro_event_id'::uuid),
  1,
  'alice can read an event in her own community'
);

select is(
  (select count(*)::int from public.events where id = :'otra_event_id'::uuid),
  0,
  'alice cannot read an event in a community she does not belong to'
);

select is(
  (select count(*)::int from public.memberships where community_id = :'otra_id'::uuid),
  0,
  'alice cannot read memberships of a community she does not belong to'
);

call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'bob_id'::uuid);

select is(
  (select count(*)::int from public.events where id = :'faro_event_id'::uuid),
  0,
  'bob cannot read an event in a community he does not belong to'
);

select is(
  (select count(*)::int from public.memberships where community_id = :'faro_id'::uuid),
  0,
  'bob cannot read memberships of a community he does not belong to'
);

call test_helpers.clear_authentication();

select * from finish();
rollback;
