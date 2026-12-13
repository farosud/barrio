-- Ticket 006: the basic report entry point on an event - a member can
-- file their own report, never one attributed to someone else; reading
-- stays reporter-only (ticket 002's existing select policy, unchanged).
begin;
select plan(4);

select test_helpers.create_community('faro-test-006b') as faro_id \gset
select test_helpers.create_user('reporter006') as reporter_id \gset
select test_helpers.create_user('other006') as other_id \gset
select test_helpers.create_user('host006b') as host_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'reporter_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'other_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'organizer');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'evento reportable', now() + interval '2 days', 10, 'published')
returning id as event_id \gset

call test_helpers.authenticate_as(:'reporter_id'::uuid);

select lives_ok(
  format(
    $sql$insert into public.reports (reporter_id, target_type, target_id, reason)
         values (%L, 'event', %L, 'spam')$sql$,
    :'reporter_id'::uuid, :'event_id'::uuid
  ),
  'a member can file their own report on an event'
);

select throws_ok(
  format(
    $sql$insert into public.reports (reporter_id, target_type, target_id, reason)
         values (%L, 'event', %L, 'spam')$sql$,
    :'other_id'::uuid, :'event_id'::uuid
  ),
  'new row violates row-level security policy for table "reports"',
  'a member cannot file a report attributed to someone else'
);

select is(
  (select count(*)::int from public.reports where reporter_id = :'reporter_id'::uuid),
  1,
  'the report is recorded for its reporter'
);

call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'other_id'::uuid);

select is(
  (select count(*)::int from public.reports where reporter_id = :'reporter_id'::uuid),
  0,
  'another member cannot read someone else''s report'
);

call test_helpers.clear_authentication();

select * from finish();
rollback;
