-- Ticket 013: cancel_plan_cascade() - who may cancel, the RSVP cascade
-- (going/maybe/waitlist -> cancelled, no waitlist promotion), scout
-- invite revocation, the in-app notification fan-out, approval rows
-- staying untouched, and that an attendee can still read the cancelled
-- event afterward (020261213080003's RLS fix) while a stranger cannot.
-- Uses a unique community slug ('faro-test-013b') - never the seeded
-- 'faro' or the shared 'faro-test'.
begin;
select plan(19);

select test_helpers.create_community('faro-test-013b') as faro_id \gset

select test_helpers.create_user('host013b') as host_id \gset
select test_helpers.create_user('member013b') as member_id \gset
select test_helpers.create_user('organizer013b') as organizer_id \gset
select test_helpers.create_user('goer013b') as goer_id \gset
select test_helpers.create_user('maybe013b') as maybe_id \gset
select test_helpers.create_user('waiter013b') as waiter_id \gset
select test_helpers.create_user('notgoing013b') as not_going_id \gset
select test_helpers.create_user('invitee013b') as invitee_id \gset
select test_helpers.create_user('pendinginvitee013b') as pending_invitee_id \gset
select test_helpers.create_user('stranger013b') as stranger_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'goer_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'maybe_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'waiter_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'not_going_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'invitee_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'pending_invitee_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'stranger_id'::uuid, 'member');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'picnic original', now() + interval '3 days', 2, 'published', 'in_person', 'parque')
returning id as event_id \gset

insert into public.approvals (event_id, status, decided_by, decided_at) values (:'event_id'::uuid, 'not_required', null, null);

insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'goer_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'maybe_id'::uuid, 'maybe');
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'event_id'::uuid, :'waiter_id'::uuid, 'waitlist', 1);
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'not_going_id'::uuid, 'not_going');
insert into public.event_invites (event_id, user_id, status, reason) values (:'event_id'::uuid, :'invitee_id'::uuid, 'visible', 'te puede gustar');
insert into public.event_invites (event_id, user_id, status, reason) values (:'event_id'::uuid, :'pending_invitee_id'::uuid, 'pending', 'te puede gustar');

-- A plain member who neither hosts nor manages the community cannot cancel.
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format($sql$select public.cancel_plan_cascade(%L, null)$sql$, :'event_id'::uuid),
  'only the host, a co-host, or an organizer/admin can cancel this event',
  'a plain member cannot cancel a plan they do not manage'
);
call test_helpers.clear_authentication();

-- The host cancels, with a note.
call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select status::text from public.cancel_plan_cascade(:'event_id'::uuid, 'se cayó el lugar')),
  'cancelled',
  'the host cancels the event'
);
call test_helpers.clear_authentication();

-- Cancelling it again is rejected, not a silent no-op.
call test_helpers.authenticate_as(:'organizer_id'::uuid);
select throws_ok(
  format($sql$select public.cancel_plan_cascade(%L, null)$sql$, :'event_id'::uuid),
  'this event is already cancelled',
  'cancelling an already-cancelled event is rejected'
);
call test_helpers.clear_authentication();

-- going/maybe/waitlist RSVPs all become cancelled, with no waitlist position left.
select is(
  (select status::text from public.rsvps where event_id = :'event_id'::uuid and user_id = :'goer_id'::uuid),
  'cancelled',
  'the going RSVP becomes cancelled'
);

select is(
  (select status::text from public.rsvps where event_id = :'event_id'::uuid and user_id = :'maybe_id'::uuid),
  'cancelled',
  'the maybe RSVP becomes cancelled'
);

select is(
  (select status::text from public.rsvps where event_id = :'event_id'::uuid and user_id = :'waiter_id'::uuid),
  'cancelled',
  'the waitlisted RSVP becomes cancelled'
);

select is(
  (select waitlist_position from public.rsvps where event_id = :'event_id'::uuid and user_id = :'waiter_id'::uuid),
  null,
  'no waitlist promotion happens on a cancelled event - the waitlist position is cleared, not reassigned'
);

-- An RSVP that was already not_going is left as-is, not touched or re-notified.
select is(
  (select status::text from public.rsvps where event_id = :'event_id'::uuid and user_id = :'not_going_id'::uuid),
  'not_going',
  'an RSVP that was already not_going is left untouched'
);

-- Scout invites: both pending and visible are revoked, so neither ever shows.
select is(
  (select status::text from public.event_invites where event_id = :'event_id'::uuid and user_id = :'invitee_id'::uuid),
  'revoked',
  'a visible scout invite is revoked on cancellation'
);

select is(
  (select status::text from public.event_invites where event_id = :'event_id'::uuid and user_id = :'pending_invitee_id'::uuid),
  'revoked',
  'a still-pending scout invite is also revoked on cancellation'
);

-- Approval rows stay exactly as they were - cancellation doesn't touch them.
select is(
  (select status::text from public.approvals where event_id = :'event_id'::uuid),
  'not_required',
  'the approvals row is left untouched by cancellation'
);

-- Notifications: going/maybe/waitlist RSVPs and the visible invitee get
-- one, with the note; the already-not_going RSVP and the pending invitee get none.
select is(
  (select (payload ->> 'note') from public.notifications where user_id = :'goer_id'::uuid and type = 'event_cancelled'),
  'se cayó el lugar',
  'the going RSVP is notified of the cancellation with the note'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'maybe_id'::uuid and type = 'event_cancelled'),
  1,
  'the maybe RSVP is notified of the cancellation'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'waiter_id'::uuid and type = 'event_cancelled'),
  1,
  'the waitlisted RSVP is notified of the cancellation'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'invitee_id'::uuid and type = 'event_cancelled'),
  1,
  'the invitee whose scout invite was already visible is notified of the cancellation'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'not_going_id'::uuid and type = 'event_cancelled'),
  0,
  'a member who was already not_going is not notified'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'pending_invitee_id'::uuid and type = 'event_cancelled'),
  0,
  'an invitee whose scout invite never became visible is not notified'
);

-- Visibility (20261213080003): the going RSVP holder can still read the
-- cancelled event and see its status; a stranger with no RSVP cannot.
call test_helpers.authenticate_as(:'goer_id'::uuid);
select is(
  (select status::text from public.events where id = :'event_id'::uuid),
  'cancelled',
  'a member who RSVP''d can still read the cancelled event and see it is cancelled'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'stranger_id'::uuid);
select is(
  (select count(*)::int from public.events where id = :'event_id'::uuid),
  0,
  'a member who never engaged with the plan can no longer read it once cancelled'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
