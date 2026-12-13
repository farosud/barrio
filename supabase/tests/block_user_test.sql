-- Ticket 014: block_user() - self-block refused with a friendly error,
-- idempotent, cancels a pending/visible scout invite between the two in
-- either direction, and the feed/attendee-list/event visibility it builds
-- on (ticket 002/008/010) is hidden both ways and restored by unblocking.
-- Unique fixture slug ('faro-test-014'), never 'faro' or 'faro-test'.
begin;
select plan(21);

select test_helpers.create_community('faro-test-014') as faro_id \gset

select test_helpers.create_user('blocku-a') as a_id \gset
select test_helpers.create_user('blocku-b') as b_id \gset
select test_helpers.create_user('blocku-c') as c_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'a_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'b_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'c_id'::uuid, 'member');

-- Self-block is refused with a friendly error, not the raw constraint violation.
call test_helpers.authenticate_as(:'a_id'::uuid);
select throws_ok(
  format($sql$select public.block_user(%L::uuid)$sql$, :'a_id'::uuid),
  'no podés bloquearte a vos mismo',
  'block_user refuses a self-block with a friendly error'
);
call test_helpers.clear_authentication();

-- A blocks B.
call test_helpers.authenticate_as(:'a_id'::uuid);
select lives_ok(
  format($sql$select public.block_user(%L::uuid)$sql$, :'b_id'::uuid),
  'a member can block another member via block_user()'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.blocks where blocker_id = :'a_id'::uuid and blocked_id = :'b_id'::uuid),
  1,
  'the block was recorded'
);

-- Idempotent: calling it again does not error and does not duplicate the row.
call test_helpers.authenticate_as(:'a_id'::uuid);
select lives_ok(
  format($sql$select public.block_user(%L::uuid)$sql$, :'b_id'::uuid),
  'blocking an already-blocked member again does not raise'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.blocks where blocker_id = :'a_id'::uuid and blocked_id = :'b_id'::uuid),
  1,
  'blocking again did not create a second row'
);

-- Events: A hosts a published event, B hosts a published event - each
-- becomes invisible to the other once blocked, visible to a third member.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'a_id'::uuid, 'casual_meetup', 'plan de a', now() + interval '2 days', 10, 'published')
returning id as a_event_id \gset

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'b_id'::uuid, 'casual_meetup', 'plan de b', now() + interval '2 days', 10, 'published')
returning id as b_event_id \gset

call test_helpers.authenticate_as(:'b_id'::uuid);
select is(
  (select count(*)::int from public.events where id = :'a_event_id'::uuid),
  0,
  'B cannot see A''s event after A blocked B'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'a_id'::uuid);
select is(
  (select count(*)::int from public.events where id = :'b_event_id'::uuid),
  0,
  'A cannot see B''s event either - blocks hide both ways'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'c_id'::uuid);
select is(
  (select count(*)::int from public.events where id in (:'a_event_id'::uuid, :'b_event_id'::uuid)),
  2,
  'a third, unblocked member still sees both events'
);
call test_helpers.clear_authentication();

-- Attendee list: both A and B are "going" to C's event; after the block,
-- get_event_attendees() excludes the blocked person in either direction.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'c_id'::uuid, 'casual_meetup', 'plan de c', now() + interval '2 days', 10, 'published')
returning id as c_event_id \gset

insert into public.rsvps (event_id, user_id, status) values (:'c_event_id'::uuid, :'a_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'c_event_id'::uuid, :'b_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'c_event_id'::uuid, :'c_id'::uuid, 'going');

call test_helpers.authenticate_as(:'a_id'::uuid);
select is(
  (select count(*)::int from public.get_event_attendees(:'c_event_id'::uuid) where user_id = :'b_id'::uuid),
  0,
  'A does not see blocked B in the attendee list'
);
select is(
  (select count(*)::int from public.get_event_attendees(:'c_event_id'::uuid) where user_id = :'c_id'::uuid),
  1,
  'A still sees unblocked C in the attendee list'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'b_id'::uuid);
select is(
  (select count(*)::int from public.get_event_attendees(:'c_event_id'::uuid) where user_id = :'a_id'::uuid),
  0,
  'B does not see blocked A in the attendee list either'
);
call test_helpers.clear_authentication();

-- Scout invites between the two are cancelled by block_user(), in either
-- direction: A invited B to A's own scout event, and B invited A to B's
-- own scout event (the rows are inserted directly as test setup -
-- create_scout_invites() has its own ticket 012 coverage for the
-- creation path itself). Dedicated events, not a_event_id/b_event_id -
-- those stay audience='everyone' so the general feed-visibility
-- assertions below aren't affected by a scout invite's own visibility
-- rule once it's revoked.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, audience)
values (:'faro_id'::uuid, :'a_id'::uuid, 'casual_meetup', 'scout de a', now() + interval '2 days', 10, 'published', 'scout')
returning id as a_scout_event_id \gset

insert into public.events (community_id, host_id, type, title, start_at, max_people, status, audience)
values (:'faro_id'::uuid, :'b_id'::uuid, 'casual_meetup', 'scout de b', now() + interval '2 days', 10, 'published', 'scout')
returning id as b_scout_event_id \gset

insert into public.event_invites (event_id, user_id, reason, status)
values (:'a_scout_event_id'::uuid, :'b_id'::uuid, 'le gusta esto', 'visible');

insert into public.event_invites (event_id, user_id, reason, status)
values (:'b_scout_event_id'::uuid, :'a_id'::uuid, 'le gusta esto', 'pending');

select is(
  (select status::text from public.event_invites where event_id = :'a_scout_event_id'::uuid and user_id = :'b_id'::uuid),
  'visible',
  'sanity check: the scout invite from A to B starts visible'
);

-- A blocks B a second time (a fresh pair for this section, so the
-- "already blocked" case above does not interfere): use C as the blocker
-- target instead by re-pointing at the A/B pair we already blocked.
call test_helpers.authenticate_as(:'a_id'::uuid);
select public.block_user(:'b_id'::uuid);
call test_helpers.clear_authentication();

select is(
  (select status::text from public.event_invites where event_id = :'a_scout_event_id'::uuid and user_id = :'b_id'::uuid),
  'revoked',
  'the scout invite A sent to B is revoked once A blocks B'
);
select is(
  (select status::text from public.event_invites where event_id = :'b_scout_event_id'::uuid and user_id = :'a_id'::uuid),
  'revoked',
  'the scout invite B sent to A is revoked too - both directions'
);

-- Unblocking (the existing ticket 010 direct-delete path) restores visibility.
call test_helpers.authenticate_as(:'a_id'::uuid);
select lives_ok(
  format($sql$delete from public.blocks where blocker_id = %L and blocked_id = %L$sql$, :'a_id'::uuid, :'b_id'::uuid),
  'A can unblock B'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'b_id'::uuid);
select is(
  (select count(*)::int from public.events where id = :'a_event_id'::uuid),
  1,
  'B sees A''s event again after unblocking'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'a_id'::uuid);
select is(
  (select count(*)::int from public.events where id = :'b_event_id'::uuid),
  1,
  'A sees B''s event again after unblocking'
);
select is(
  (select count(*)::int from public.get_event_attendees(:'c_event_id'::uuid) where user_id = :'b_id'::uuid),
  1,
  'A sees B in the attendee list again after unblocking'
);
call test_helpers.clear_authentication();

-- get_my_blocks(): the blocker's own list, by name.
call test_helpers.authenticate_as(:'a_id'::uuid);
select public.block_user(:'c_id'::uuid);
select is(
  (select count(*)::int from public.get_my_blocks()),
  1,
  'get_my_blocks() lists exactly the one remaining block (A blocked C, unblocked B)'
);
call test_helpers.clear_authentication();

-- block_user requires an authenticated caller.
select throws_ok(
  format($sql$select public.block_user(%L::uuid)$sql$, :'b_id'::uuid),
  'block_user requires an authenticated caller',
  'block_user refuses an unauthenticated call'
);

-- A member cannot call block_user naming themself as the actor for someone else -
-- there is no "p_actor" argument at all, auth.uid() is always the caller,
-- so this is really re-confirming RLS-equivalent isolation: C was never
-- touched by any of A's calls above.
select is(
  (select count(*)::int from public.blocks where blocker_id = :'c_id'::uuid),
  0,
  'C never ended up blocking anyone through another member''s calls'
);

select * from finish();
rollback;
