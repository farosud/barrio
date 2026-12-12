-- Ticket 006 fields landed in ticket 002's schema: max_people range, and
-- the location_type / audience / repeat_weekly defaults.
begin;
select plan(5);

select test_helpers.create_user('hosti') as host_id \gset
select test_helpers.create_community('faro-test') as faro_id \gset
select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'member');

select throws_ok(
  format(
    $sql$insert into public.events (community_id, host_id, type, title, start_at, max_people)
         values (%L, %L, 'casual_meetup', 'demasiada gente', now(), 10000)$sql$,
    :'faro_id'::uuid, :'host_id'::uuid
  ),
  'new row for relation "events" violates check constraint "events_max_people_range"',
  'max_people over 9999 is rejected'
);

select throws_ok(
  format(
    $sql$insert into public.events (community_id, host_id, type, title, start_at, max_people)
         values (%L, %L, 'casual_meetup', 'nadie', now(), 0)$sql$,
    :'faro_id'::uuid, :'host_id'::uuid
  ),
  'new row for relation "events" violates check constraint "events_max_people_range"',
  'max_people under 1 is rejected'
);

insert into public.events (community_id, host_id, type, title, start_at, max_people)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'asado chico', now(), 6)
returning id as event_id \gset

select is(
  (select location_type::text from public.events where id = :'event_id'::uuid),
  'in_person',
  'location_type defaults to in_person'
);

select is(
  (select audience::text from public.events where id = :'event_id'::uuid),
  'everyone',
  'audience defaults to everyone'
);

select is(
  (select repeat_weekly from public.events where id = :'event_id'::uuid),
  false,
  'repeat_weekly defaults to false'
);

select * from finish();
rollback;
