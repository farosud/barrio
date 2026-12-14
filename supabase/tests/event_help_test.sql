-- P0 gap: "necesito ayuda" (request_event_help). Fixture slug 'faro-test-202'.
begin;
select plan(24);

select is(has_function_privilege('anon', 'public.request_event_help(uuid)', 'execute'), false, 'anon cannot execute request_event_help');
select is(has_function_privilege('authenticated', 'public.request_event_help(uuid)', 'execute'), true, 'authenticated can execute request_event_help');

select test_helpers.create_community('faro-test-202') as c_id \gset
select test_helpers.create_user('ayuda-host') as host_id \gset
select test_helpers.create_user('ayuda-cohost') as cohost_id \gset
select test_helpers.create_user('ayuda-organizer') as organizer_id \gset
select test_helpers.create_user('ayuda-admin') as admin_id \gset
select test_helpers.create_user('ayuda-goer') as goer_id \gset
select test_helpers.create_user('ayuda-maybe') as maybe_id \gset
select test_helpers.create_user('ayuda-bystander') as bystander_id \gset
select test_helpers.create_user('ayuda-outsider') as outsider_id \gset

select test_helpers.add_membership(:'c_id'::uuid, :'host_id'::uuid, 'trusted_host');
select test_helpers.add_membership(:'c_id'::uuid, :'cohost_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'c_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'c_id'::uuid, :'goer_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'maybe_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'bystander_id'::uuid, 'member');

update public.profiles set display_name = 'Ana Ayuda' where user_id = :'goer_id'::uuid;

-- A plan happening right now, an online plan, and one next week.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'c_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan en curso', now() - interval '30 minutes', now() + interval '2 hours', 20, 'published', 'in_person', 'Plaza Independencia, Mendoza')
returning id as live_id \gset
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type)
values (:'c_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan online', now() - interval '30 minutes', now() + interval '2 hours', 20, 'published', 'online')
returning id as online_id \gset
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'c_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan de la semana que viene', now() + interval '7 days', now() + interval '7 days 2 hours', 20, 'published', 'in_person', 'Parque San Martin')
returning id as later_id \gset

insert into public.event_cohosts (event_id, user_id) values (:'live_id'::uuid, :'cohost_id'::uuid);

insert into public.rsvps (event_id, user_id, status) values (:'live_id'::uuid, :'goer_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'live_id'::uuid, :'maybe_id'::uuid, 'maybe');
insert into public.rsvps (event_id, user_id, status) values (:'online_id'::uuid, :'goer_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'later_id'::uuid, :'goer_id'::uuid, 'going');

-- Refusals -------------------------------------------------------------------

call test_helpers.authenticate_as(:'maybe_id'::uuid);
select throws_ok(format('select public.request_event_help(%L)', :'live_id'), 'P0001', 'event_help_not_going', 'someone who is only "maybe" cannot ask for help');
call test_helpers.authenticate_as(:'bystander_id'::uuid);
select throws_ok(format('select public.request_event_help(%L)', :'live_id'), 'P0001', 'event_help_not_going', 'a member who did not RSVP cannot ask for help');
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(format('select public.request_event_help(%L)', :'live_id'), 'P0001', 'event_help_not_member', 'someone outside the community cannot ask for help');
call test_helpers.authenticate_as(:'goer_id'::uuid);
select throws_ok(format('select public.request_event_help(%L)', :'online_id'), 'P0001', 'event_help_online', 'an online plan has no in-person help');
select throws_ok(format('select public.request_event_help(%L)', :'later_id'), 'P0001', 'event_help_outside_window', 'before the check-in window opens it is refused');
select throws_ok(format('select public.request_event_help(%L)', gen_random_uuid()), 'P0001', 'event_help_not_found', 'an unknown plan is refused');
call test_helpers.clear_authentication();

select is((select count(*)::int from public.notifications where type = 'safety_help_request'), 0, 'refused calls notified nobody');
select is((select count(*)::int from public.event_help_requests), 0, 'refused calls stored nothing');

-- A real request ---------------------------------------------------------------

call test_helpers.authenticate_as(:'goer_id'::uuid);
select is(public.request_event_help(:'live_id'::uuid), 4, 'host, co-host, organizer and admin are told (4 people)');
call test_helpers.clear_authentication();

select is(
  (select array_agg(user_id order by user_id) from public.notifications where type = 'safety_help_request'),
  (select array_agg(x order by x) from unnest(array[:'host_id'::uuid, :'cohost_id'::uuid, :'organizer_id'::uuid, :'admin_id'::uuid]) x),
  'exactly those four got a notice'
);
select is((select count(*)::int from public.notifications where type = 'safety_help_request' and user_id in (:'goer_id'::uuid, :'maybe_id'::uuid, :'bystander_id'::uuid)), 0, 'the requester and other members are not notified');
select is(
  (select payload ->> 'requester_name' from public.notifications where type = 'safety_help_request' and user_id = :'host_id'::uuid),
  'Ana Ayuda', 'the notice names the requester'
);
select is(
  (select payload ->> 'place' from public.notifications where type = 'safety_help_request' and user_id = :'host_id'::uuid),
  'Plaza Independencia, Mendoza', 'the notice carries the plan''s address, not a live position'
);
select is((select notified_count from public.event_help_requests where user_id = :'goer_id'::uuid), 4, 'the request row remembers how many were told');

-- A second tap inside 10 minutes does not notify again ---------------------------------

call test_helpers.authenticate_as(:'goer_id'::uuid);
select is(public.request_event_help(:'live_id'::uuid), 4, 'tapping again returns the same answer');
call test_helpers.clear_authentication();
select is((select count(*)::int from public.notifications where type = 'safety_help_request'), 4, 'and sends no new notices');
select is((select count(*)::int from public.event_help_requests), 1, 'and stores no second request');

-- After 10 minutes a new request notifies again --------------------------------------------

update public.event_help_requests set created_at = now() - interval '11 minutes';
call test_helpers.authenticate_as(:'goer_id'::uuid);
select is(public.request_event_help(:'live_id'::uuid), 4, 'after 10 minutes a new request goes out');
call test_helpers.clear_authentication();
select is((select count(*)::int from public.notifications where type = 'safety_help_request'), 8, 'with its own notices');

-- Visibility of the request rows ---------------------------------------------------------

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is((select count(*)::int from public.event_help_requests), 2, 'an organizer can read the requests for plans they run');
call test_helpers.authenticate_as(:'bystander_id'::uuid);
select is((select count(*)::int from public.event_help_requests), 0, 'another member cannot read them');
call test_helpers.authenticate_as(:'goer_id'::uuid);
select is((select count(*)::int from public.event_help_requests), 2, 'the requester reads their own');
call test_helpers.clear_authentication();

select * from finish();
rollback;
