-- P0 gap: resync_imported_event() (link-import re-sync). Fixture slug 'faro-test-106'.
begin;
select plan(11);

select is(has_function_privilege('anon', 'public.resync_imported_event(uuid, timestamptz, timestamptz, jsonb, timestamptz)', 'execute'), false, 'anon cannot execute resync_imported_event');
select is(has_function_privilege('authenticated', 'public.resync_imported_event(uuid, timestamptz, timestamptz, jsonb, timestamptz)', 'execute'), false, 'authenticated cannot execute resync_imported_event');
select is(has_function_privilege('service_role', 'public.resync_imported_event(uuid, timestamptz, timestamptz, jsonb, timestamptz)', 'execute'), true, 'service_role can execute resync_imported_event');

select test_helpers.create_community('faro-test-106') as c_id \gset
select test_helpers.create_user('resync-host') as host_id \gset
select test_helpers.create_user('resync-guest') as guest_id \gset
select test_helpers.add_membership(:'c_id'::uuid, :'host_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'guest_id'::uuid, 'member');

insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, source_url)
values (:'c_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan importado', now() + interval '3 days', now() + interval '3 days 2 hours', 10, 'published', 'https://lu.ma/example-test')
returning id as ev_id \gset
insert into public.event_sources (event_id, source_site, raw_data)
values (:'ev_id'::uuid, 'luma', jsonb_build_object('startDate', '2026-12-20T20:00:00-03:00', 'endDate', '2026-12-20T22:00:00-03:00'));
insert into public.rsvps (event_id, user_id, status) values (:'ev_id'::uuid, :'guest_id'::uuid, 'going');

-- The page is the same as at import: nothing changes, only synced_at is set.
select is(
  public.resync_imported_event(:'ev_id'::uuid, now() + interval '3 days', now() + interval '3 days 2 hours',
    jsonb_build_object('startDate', '2026-12-20T20:00:00-03:00', 'endDate', '2026-12-20T22:00:00-03:00')),
  false,
  'an unchanged page changes nothing'
);
select isnt((select synced_at from public.event_sources where event_id = :'ev_id'::uuid), null, 'and records the check');

-- The source moves the plan an hour later.
select is(
  public.resync_imported_event(:'ev_id'::uuid, now() + interval '3 days 1 hour', now() + interval '3 days 3 hours',
    jsonb_build_object('startDate', '2026-12-20T21:00:00-03:00', 'endDate', '2026-12-20T23:00:00-03:00')),
  true,
  'a changed page moves the plan'
);
select is((select ics_sequence from public.events where id = :'ev_id'::uuid), 1, 'bumps the calendar sequence');
select is((select count(*)::int from public.notifications where user_id = :'guest_id'::uuid and type = 'event_changed'), 1, 'tells the people who are going');

-- Running the same page again is a no-op (idempotent).
select is(
  public.resync_imported_event(:'ev_id'::uuid, now() + interval '3 days 1 hour', now() + interval '3 days 3 hours',
    jsonb_build_object('startDate', '2026-12-20T21:00:00-03:00', 'endDate', '2026-12-20T23:00:00-03:00')),
  false,
  'the same page twice changes nothing more'
);
select is((select count(*)::int from public.notifications where user_id = :'guest_id'::uuid and type = 'event_changed'), 1, 'and notifies no one twice');

-- A cancelled plan is left alone.
update public.events set status = 'cancelled' where id = :'ev_id'::uuid;
select is(
  public.resync_imported_event(:'ev_id'::uuid, now() + interval '4 days', null, jsonb_build_object('startDate', '2026-12-22T20:00:00-03:00')),
  false,
  'a cancelled plan is not touched'
);

select * from finish();
rollback;
