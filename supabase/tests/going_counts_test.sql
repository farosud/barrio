-- Bug fix: get_event_going_counts() gives every member who can see an event
-- the real number of "going" RSVPs (the rsvps SELECT policy only exposes a
-- member's own row), counts only 'going', and returns nothing for events the
-- caller cannot read. Uses a unique community slug ('faro-test-goingcounts').
begin;
select plan(10);

select test_helpers.create_community('faro-test-goingcounts') as faro_id \gset
select test_helpers.create_community('faro-test-goingcounts-other') as other_id \gset

select test_helpers.create_user('gchost') as host_id \gset
select test_helpers.create_user('gcgoing1') as going1_id \gset
select test_helpers.create_user('gcgoing2') as going2_id \gset
select test_helpers.create_user('gcmaybe') as maybe_id \gset
select test_helpers.create_user('gcviewer') as viewer_id \gset
select test_helpers.create_user('gcoutsider') as outsider_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'trusted_host');
select test_helpers.add_membership(:'faro_id'::uuid, :'going1_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'going2_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'maybe_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'viewer_id'::uuid, 'member');
select test_helpers.add_membership(:'other_id'::uuid, :'outsider_id'::uuid, 'member');

insert into public.events (community_id, host_id, type, title, location_type, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'dinner', 'cena con conteo', 'in_person', now() + interval '2 days', 8, 'published')
returning id as event_id \gset

insert into public.events (community_id, host_id, type, title, location_type, start_at, max_people, status, audience)
values (:'faro_id'::uuid, :'host_id'::uuid, 'dinner', 'cena solo scout', 'in_person', now() + interval '3 days', 6, 'published', 'scout')
returning id as scout_event_id \gset

insert into public.rsvps (event_id, user_id, status) values
  (:'event_id'::uuid, :'going1_id'::uuid, 'going'),
  (:'event_id'::uuid, :'going2_id'::uuid, 'going'),
  (:'event_id'::uuid, :'maybe_id'::uuid, 'maybe'),
  (:'scout_event_id'::uuid, :'going1_id'::uuid, 'going');

-- The bug: a plain member reading rsvps directly sees none of the others' rows.
call test_helpers.authenticate_as(:'viewer_id'::uuid);
select is(
  (select count(*)::int from public.rsvps where event_id = :'event_id'::uuid and status = 'going'),
  0,
  'a plain member cannot read other members'' going RSVPs directly (why the count was 0)'
);
select is(
  (select going_count from public.get_event_going_counts(array[:'event_id'::uuid])),
  2,
  'a plain member gets the real going count, counting only going (not maybe)'
);
select is(
  (select going_count from public.get_event_going_counts(array[:'scout_event_id'::uuid])),
  null,
  'a member who cannot see a scout-audience event gets no count for it'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'going1_id'::uuid);
select is(
  (select going_count from public.get_event_going_counts(array[:'event_id'::uuid])),
  2,
  'a going attendee gets the full count, not just their own row'
);
select is(
  (select going_count from public.get_event_going_counts(array[:'scout_event_id'::uuid])),
  1,
  'a member with an RSVP on a scout-audience event can read its count'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select going_count from public.get_event_going_counts(array[:'event_id'::uuid, :'scout_event_id'::uuid]) order by going_count desc limit 1),
  2,
  'the host gets counts for several events at once'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is(
  (select count(*)::int from public.get_event_going_counts(array[:'event_id'::uuid])),
  0,
  'a member of another community gets no count'
);
call test_helpers.clear_authentication();

insert into public.blocks (blocker_id, blocked_id) values (:'viewer_id'::uuid, :'host_id'::uuid);
call test_helpers.authenticate_as(:'viewer_id'::uuid);
select is(
  (select count(*)::int from public.get_event_going_counts(array[:'event_id'::uuid])),
  0,
  'a member who blocked the host (and cannot see the event) gets no count'
);
call test_helpers.clear_authentication();

select ok(
  not has_function_privilege('anon', 'public.get_event_going_counts(uuid[])', 'execute'),
  'anon cannot execute get_event_going_counts'
);
select ok(
  has_function_privilege('authenticated', 'public.get_event_going_counts(uuid[])', 'execute'),
  'authenticated can execute get_event_going_counts'
);

select * from finish();
rollback;
