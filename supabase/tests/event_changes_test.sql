-- Ticket 010 (as reshaped by ticket 027): cancel_event() is now a redirect to
-- cancel_plan_cascade() (manages_event()-gated, bumps ics_sequence, notifies
-- going/maybe/waitlist RSVPs), set_rsvp()'s new rsvp_confirmation
-- notification, and get_event_attendees()'s block filter. reschedule_event()
-- no longer exists (update_plan() replaced it; see unify_cancel_test.sql). Unique fixture slug
-- ('faro-test-010b'), never 'faro' or 'faro-test'.
begin;
select plan(12);

select test_helpers.create_community('faro-test-010b') as faro_id \gset

select test_helpers.create_user('chost') as host_id \gset
select test_helpers.create_user('cgoing1') as going1_id \gset
select test_helpers.create_user('cgoing2') as going2_id \gset
select test_helpers.create_user('cwaitlist') as waitlist_id \gset
select test_helpers.create_user('cmaybe') as maybe_id \gset
select test_helpers.create_user('coutsider') as outsider_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'going1_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'going2_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'waitlist_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'maybe_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'outsider_id'::uuid, 'member');

-- going1 calls set_rsvp() directly later in this file (everyone else's
-- RSVP rows are inserted straight into the table), so only going1 needs
-- to pass set_rsvp()'s own verification gate.
update public.users set email_verified_at = now() where id = :'going1_id'::uuid;

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan a cancelar', now() + interval '2 days', 10, 'published')
returning id as cancel_event_id \gset

insert into public.rsvps (event_id, user_id, status) values
  (:'cancel_event_id'::uuid, :'going1_id'::uuid, 'going'),
  (:'cancel_event_id'::uuid, :'going2_id'::uuid, 'going'),
  (:'cancel_event_id'::uuid, :'waitlist_id'::uuid, 'waitlist'),
  (:'cancel_event_id'::uuid, :'maybe_id'::uuid, 'maybe');

-- A plain (non-managing) member cannot cancel.
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format($sql$select public.cancel_event(%L)$sql$, :'cancel_event_id'::uuid),
  'only the host, a co-host, or an organizer/admin can cancel this event',
  'a non-managing member cannot cancel the plan'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host_id'::uuid);
select is((public.cancel_event(:'cancel_event_id'::uuid)).status::text, 'cancelled', 'the host can cancel their own plan');
call test_helpers.clear_authentication();

select is((select ics_sequence from public.events where id = :'cancel_event_id'::uuid), 1, 'cancelling bumps ics_sequence');

select is(
  (select count(*)::int from public.notifications where user_id = :'going1_id'::uuid and type = 'event_cancelled'),
  1,
  'going1 gets an event_cancelled notification'
);
select is(
  (select count(*)::int from public.notifications where user_id = :'going2_id'::uuid and type = 'event_cancelled'),
  1,
  'going2 gets an event_cancelled notification'
);
select is(
  (select count(*)::int from public.notifications where user_id = :'waitlist_id'::uuid and type = 'event_cancelled'),
  1,
  'the waitlisted RSVP gets a cancellation notice (ticket 013 widened the audience)'
);
select is(
  (select count(*)::int from public.notifications where user_id = :'maybe_id'::uuid and type = 'event_cancelled'),
  1,
  '"maybe" gets a cancellation notice too'
);

call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format($sql$select public.cancel_event(%L)$sql$, :'cancel_event_id'::uuid),
  'this event is already cancelled',
  'cancelling an already-cancelled plan is rejected, not double-notified'
);
call test_helpers.clear_authentication();

-- set_rsvp()'s new rsvp_confirmation notification.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan para confirmar rsvp', now() + interval '2 days', 10, 'published')
returning id as confirm_event_id \gset

call test_helpers.authenticate_as(:'going1_id'::uuid);
select public.set_rsvp(:'confirm_event_id'::uuid, 'going');
select public.set_rsvp(:'confirm_event_id'::uuid, 'going'); -- idempotent re-confirmation
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.notifications where user_id = :'going1_id'::uuid and type = 'rsvp_confirmation'),
  1,
  'confirming "going" sends exactly one rsvp_confirmation notification, even after RSVPing the same status again'
);

-- get_event_attendees() excludes a blocked person, both ways.
insert into public.rsvps (event_id, user_id, status) values (:'confirm_event_id'::uuid, :'going2_id'::uuid, 'going');

call test_helpers.authenticate_as(:'going1_id'::uuid);
select is(
  (select count(*)::int from public.get_event_attendees(:'confirm_event_id'::uuid) where user_id = :'going2_id'::uuid),
  1,
  'before any block, going1 sees going2 as a fellow attendee'
);
call test_helpers.clear_authentication();

insert into public.blocks (blocker_id, blocked_id) values (:'going1_id'::uuid, :'going2_id'::uuid);

call test_helpers.authenticate_as(:'going1_id'::uuid);
select is(
  (select count(*)::int from public.get_event_attendees(:'confirm_event_id'::uuid) where user_id = :'going2_id'::uuid),
  0,
  'after going1 blocks going2, going1 no longer sees going2 as an attendee'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'going2_id'::uuid);
select is(
  (select count(*)::int from public.get_event_attendees(:'confirm_event_id'::uuid) where user_id = :'going1_id'::uuid),
  0,
  'the block hides going1 from going2 too - it works both ways'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
