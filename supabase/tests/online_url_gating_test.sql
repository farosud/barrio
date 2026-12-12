-- Ticket 006 scope, enforced in ticket 002's schema: online_url is only
-- readable by members with a "going" RSVP, the host, a co-host, or a
-- community organizer/admin.
begin;
select plan(6);

select test_helpers.create_user('hosti') as host_id \gset
select test_helpers.create_user('cohosti') as cohost_id \gset
select test_helpers.create_user('organizador') as organizer_id \gset
select test_helpers.create_user('asistente') as going_id \gset
select test_helpers.create_user('curioso') as lurker_id \gset
select test_helpers.create_community('faro-test') as faro_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'trusted_host');
select test_helpers.add_membership(:'faro_id'::uuid, :'cohost_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'going_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'lurker_id'::uuid, 'member');

insert into public.events (community_id, host_id, type, title, location_type, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'group_call', 'llamada de fin de año', 'online', now() + interval '3 days', 50, 'published')
returning id as event_id \gset

insert into public.event_online_links (event_id, online_url)
values (:'event_id'::uuid, 'https://meet.google.com/abc-defg-hij');

insert into public.event_cohosts (event_id, user_id) values (:'event_id'::uuid, :'cohost_id'::uuid);
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'going_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'lurker_id'::uuid, 'maybe');

call test_helpers.authenticate_as(:'going_id'::uuid);
select is(
  (select online_url from public.event_online_links where event_id = :'event_id'::uuid),
  'https://meet.google.com/abc-defg-hij',
  'a member who RSVP''d going can read the online link'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select count(*)::int from public.event_online_links where event_id = :'event_id'::uuid),
  1,
  'the host can read the online link without RSVPing'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'cohost_id'::uuid);
select is(
  (select count(*)::int from public.event_online_links where event_id = :'event_id'::uuid),
  1,
  'a co-host can read the online link without RSVPing'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is(
  (select count(*)::int from public.event_online_links where event_id = :'event_id'::uuid),
  1,
  'a community organizer can read the online link without RSVPing'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'lurker_id'::uuid);
select is(
  (select count(*)::int from public.event_online_links where event_id = :'event_id'::uuid),
  0,
  'a member who RSVP''d "maybe" (not going) cannot read the online link'
);
call test_helpers.clear_authentication();

-- A member with no RSVP at all, and who does not manage the event, sees
-- the event itself (it is published, in their community) but not the link.
select test_helpers.create_user('sinrsvp') as no_rsvp_id \gset
select test_helpers.add_membership(:'faro_id'::uuid, :'no_rsvp_id'::uuid, 'member');

call test_helpers.authenticate_as(:'no_rsvp_id'::uuid);
select is(
  (select count(*)::int from public.events where id = :'event_id'::uuid)
  - (select count(*)::int from public.event_online_links where event_id = :'event_id'::uuid),
  1,
  'a member with no RSVP sees the event but not its online link'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
