-- Ticket 010: cancel_event()/reschedule_event() (manages_event()-gated,
-- notify going RSVPs only, bump ics_sequence, no duplicate notice on a
-- no-op resubmit), set_rsvp()'s new rsvp_confirmation notification, and
-- get_event_attendees()'s block filter. Unique fixture slug
-- ('faro-test-010b'), never 'faro' or 'faro-test'.
begin;
select plan(19);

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
  'only the host or organizers can cancel this plan',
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
  (select count(*)::int from public.notifications where user_id = :'waitlist_id'::uuid),
  0,
  'the waitlisted RSVP gets no cancellation notice'
);
select is(
  (select count(*)::int from public.notifications where user_id = :'maybe_id'::uuid),
  0,
  '"maybe" gets no cancellation notice either - only going RSVPs'
);

call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format($sql$select public.cancel_event(%L)$sql$, :'cancel_event_id'::uuid),
  'this plan is already cancelled, or does not exist',
  'cancelling an already-cancelled plan is rejected, not double-notified'
);
call test_helpers.clear_authentication();

-- reschedule_event(): a second, separate event.
insert into public.events (community_id, host_id, type, title, start_at, address, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan a reprogramar', now() + interval '2 days', 'direccion vieja', 10, 'published')
returning id as resched_event_id \gset

insert into public.rsvps (event_id, user_id, status) values
  (:'resched_event_id'::uuid, :'going1_id'::uuid, 'going'),
  (:'resched_event_id'::uuid, :'maybe_id'::uuid, 'maybe');

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format($sql$select public.reschedule_event(%L, now() + interval '3 days')$sql$, :'resched_event_id'::uuid),
  'only the host or organizers can reschedule this plan',
  'a non-managing member cannot reschedule the plan'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host_id'::uuid);
select public.reschedule_event(:'resched_event_id'::uuid, now() + interval '3 days', null, 'direccion nueva');
call test_helpers.clear_authentication();

select is((select address from public.events where id = :'resched_event_id'::uuid), 'direccion nueva', 'reschedule_event updates the address');
select is((select ics_sequence from public.events where id = :'resched_event_id'::uuid), 1, 'an actual change bumps ics_sequence once');
select is(
  (select count(*)::int from public.notifications where user_id = :'going1_id'::uuid and type = 'event_changed'),
  1,
  'the going RSVP gets exactly one event_changed notification'
);
select is(
  (select count(*)::int from public.notifications where user_id = :'maybe_id'::uuid and type = 'event_changed'),
  0,
  '"maybe" gets no change notice - only going RSVPs'
);

-- Resubmitting the exact same address is a no-op: no new sequence bump, no second notification.
call test_helpers.authenticate_as(:'host_id'::uuid);
select public.reschedule_event(:'resched_event_id'::uuid, null, null, 'direccion nueva');
call test_helpers.clear_authentication();

select is((select ics_sequence from public.events where id = :'resched_event_id'::uuid), 1, 'resubmitting the same address does not bump the sequence again');
select is(
  (select count(*)::int from public.notifications where user_id = :'going1_id'::uuid and type = 'event_changed'),
  1,
  'resubmitting the same address does not send a second event_changed notification'
);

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
