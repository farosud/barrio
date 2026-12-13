-- Ticket 027: one cancel path. cancel_plan_cascade() and update_plan() bump
-- events.ics_sequence and write dedupe_key'd notices; cancel_event() (ticket
-- 010's old name) now redirects to cancel_plan_cascade(); reschedule_event()
-- is gone. Fixture slug 'faro-test-027' - never 'faro' or 'faro-test'.
begin;
select plan(15);

select test_helpers.create_community('faro-test-027') as faro_id \gset

select test_helpers.create_user('host027') as host_id \gset
select test_helpers.create_user('goer027') as goer_id \gset
select test_helpers.create_user('maybe027') as maybe_id \gset
select test_helpers.create_user('waiter027') as waiter_id \gset
select test_helpers.create_user('outsider027') as outsider_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'goer_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'maybe_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'waiter_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'outsider_id'::uuid, 'member');

-- The one-path surface: reschedule_event() is gone, cancel_event() still exists.
select hasnt_function('public', 'reschedule_event', 'reschedule_event() no longer exists - update_plan() is the only edit path');
select has_function('public', 'cancel_event', array['uuid'], 'cancel_event(uuid) still exists as a redirect');

-- update_plan(): a real change bumps ics_sequence and notifies once.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan 027 edit', now() + interval '3 days', 10, 'published', 'in_person', 'lugar viejo')
returning id as edit_id \gset
insert into public.approvals (event_id, status) values (:'edit_id'::uuid, 'not_required');
insert into public.rsvps (event_id, user_id, status) values
  (:'edit_id'::uuid, :'goer_id'::uuid, 'going'),
  (:'edit_id'::uuid, :'maybe_id'::uuid, 'maybe');

call test_helpers.authenticate_as(:'host_id'::uuid);
select public.update_plan(p_event_id => :'edit_id'::uuid, p_title => 'plan 027 edit', p_description => null,
  p_type => 'casual_meetup', p_start_at => (select start_at from public.events where id = :'edit_id'::uuid), p_end_at => null,
  p_location_type => 'in_person', p_max_people => 10, p_address => 'lugar nuevo');
call test_helpers.clear_authentication();

select is((select ics_sequence from public.events where id = :'edit_id'::uuid), 1, 'a real edit bumps ics_sequence once');
select is(
  (select count(*)::int from public.notifications where user_id = :'goer_id'::uuid and type = 'event_changed'),
  1, 'the going RSVP gets one event_changed notice'
);
select is(
  (select count(*)::int from public.notifications where user_id = :'maybe_id'::uuid and type = 'event_changed'),
  1, 'the maybe RSVP gets one event_changed notice'
);
select is(
  (select dedupe_key from public.notifications where user_id = :'goer_id'::uuid and type = 'event_changed'),
  'event_changed:' || :'goer_id' || ':1', 'the notice carries the dedupe_key for sequence 1'
);

-- Resubmitting the same values is a no-op.
call test_helpers.authenticate_as(:'host_id'::uuid);
select public.update_plan(p_event_id => :'edit_id'::uuid, p_title => 'plan 027 edit', p_description => null,
  p_type => 'casual_meetup', p_start_at => (select start_at from public.events where id = :'edit_id'::uuid), p_end_at => null,
  p_location_type => 'in_person', p_max_people => 10, p_address => 'lugar nuevo');
call test_helpers.clear_authentication();

select is((select ics_sequence from public.events where id = :'edit_id'::uuid), 1, 'resubmitting the same values does not bump ics_sequence');
select is(
  (select count(*)::int from public.notifications where user_id = :'goer_id'::uuid and type = 'event_changed'),
  1, 'resubmitting the same values sends no second notice'
);

-- A second real edit bumps again and notifies again.
call test_helpers.authenticate_as(:'host_id'::uuid);
select public.update_plan(p_event_id => :'edit_id'::uuid, p_title => 'plan 027 renombrado', p_description => null,
  p_type => 'casual_meetup', p_start_at => (select start_at from public.events where id = :'edit_id'::uuid), p_end_at => null,
  p_location_type => 'in_person', p_max_people => 10, p_address => 'lugar nuevo');
call test_helpers.clear_authentication();

select is((select ics_sequence from public.events where id = :'edit_id'::uuid), 2, 'a second real edit bumps ics_sequence to 2');
select is(
  (select count(*)::int from public.notifications where user_id = :'goer_id'::uuid and type = 'event_changed'),
  2, 'a second real edit sends a second notice'
);

-- cancel_plan_cascade(): bumps ics_sequence, cascades, notifies with a dedupe_key.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan 027 cancel', now() + interval '2 days', 10, 'published')
returning id as cancel_id \gset
insert into public.rsvps (event_id, user_id, status, waitlist_position) values
  (:'cancel_id'::uuid, :'goer_id'::uuid, 'going', null),
  (:'cancel_id'::uuid, :'waiter_id'::uuid, 'waitlist', 1);

call test_helpers.authenticate_as(:'host_id'::uuid);
select public.cancel_plan_cascade(:'cancel_id'::uuid, 'se suspendio');
call test_helpers.clear_authentication();

select is((select ics_sequence from public.events where id = :'cancel_id'::uuid), 1, 'cancel_plan_cascade bumps ics_sequence');
select is(
  (select dedupe_key from public.notifications where user_id = :'goer_id'::uuid and type = 'event_cancelled'),
  'event_cancelled:' || :'goer_id' || ':1', 'the cancellation notice carries the dedupe_key'
);
select is(
  (select count(*)::int from public.rsvps where event_id = :'cancel_id'::uuid and status = 'cancelled'),
  2, 'both RSVPs are cancelled by the cascade'
);

-- cancel_event() (ticket 010's old name) goes through the same path.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan 027 via cancel_event', now() + interval '2 days', 10, 'published')
returning id as legacy_id \gset
insert into public.rsvps (event_id, user_id, status) values (:'legacy_id'::uuid, :'maybe_id'::uuid, 'maybe');

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format($sql$select public.cancel_event(%L)$sql$, :'legacy_id'::uuid),
  'only the host, a co-host, or an organizer/admin can cancel this event',
  'cancel_event() keeps the manager-only rule'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host_id'::uuid);
select public.cancel_event(:'legacy_id'::uuid);
call test_helpers.clear_authentication();

select is(
  (select ics_sequence from public.events where id = :'legacy_id'::uuid) || ':' ||
  (select status::text from public.rsvps where event_id = :'legacy_id'::uuid and user_id = :'maybe_id'::uuid),
  '1:cancelled', 'cancel_event() bumps ics_sequence and cancels the RSVP like cancel_plan_cascade()'
);

select * from finish();
rollback;
