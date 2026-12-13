-- Ticket 009: submit_feedback()/get_feedback_aggregate() - only a "going"
-- attendee can submit, only within the 48-hour window after the plan
-- ends, only once; hosts never read an individual row (RLS) and only see
-- aggregates once there are >= 3 responses AND 24 hours have passed;
-- see-again picks are private unless mutual, and can't name someone who
-- wasn't actually there. Time-dependent rules are tested by giving each
-- fixture event an explicit start_at/end_at relative to now(), not by
-- changing the clock. Uses a unique community slug ('faro-test-009') -
-- never 'faro' or the shared 'faro-test'.
begin;
select plan(27);

select test_helpers.create_community('faro-test-009') as faro_id \gset

select test_helpers.create_user('fbhost009') as host_id \gset
select test_helpers.create_user('fborganizer009') as organizer_id \gset
select test_helpers.create_user('fbattendee1009') as attendee1_id \gset
select test_helpers.create_user('fbattendee2009') as attendee2_id \gset
select test_helpers.create_user('fbattendee3009') as attendee3_id \gset
select test_helpers.create_user('fbnonattendee009') as non_attendee_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'trusted_host');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'attendee1_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'attendee2_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'attendee3_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'non_attendee_id'::uuid, 'member');

-- Ended an hour ago - still well within the 48-hour feedback window.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'dinner', 'cena que ya terminó', now() - interval '4 hours', now() - interval '1 hour', 10, 'published')
returning id as recent_event_id \gset

-- Hasn't ended yet (no end_at, defaults to start_at + 3h, still in the future).
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'dinner', 'cena que no empezó', now() + interval '2 hours', 10, 'published')
returning id as future_event_id \gset

-- Ended 50 hours ago - past the 48-hour window.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'dinner', 'cena de hace dos días', now() - interval '53 hours', now() - interval '50 hours', 10, 'published')
returning id as old_event_id \gset

insert into public.rsvps (event_id, user_id, status) values
  (:'recent_event_id'::uuid, :'attendee1_id'::uuid, 'going'),
  (:'recent_event_id'::uuid, :'attendee2_id'::uuid, 'going'),
  (:'recent_event_id'::uuid, :'attendee3_id'::uuid, 'going'),
  (:'future_event_id'::uuid, :'attendee1_id'::uuid, 'going'),
  (:'old_event_id'::uuid, :'attendee1_id'::uuid, 'going');

-- A member who never RSVP'd "going" cannot submit feedback at all.
call test_helpers.authenticate_as(:'non_attendee_id'::uuid);
select throws_ok(
  format($sql$select public.submit_feedback(%L, 4, 4, '{}', null, '{}')$sql$, :'recent_event_id'::uuid),
  'only members who went to this plan can leave feedback',
  'a non-attendee cannot submit feedback'
);
call test_helpers.clear_authentication();

-- Nobody can submit before the plan has ended.
call test_helpers.authenticate_as(:'attendee1_id'::uuid);
select throws_ok(
  format($sql$select public.submit_feedback(%L, 4, 4, '{}', null, '{}')$sql$, :'future_event_id'::uuid),
  'feedback for this plan is not open right now',
  'feedback cannot be submitted before the plan ends'
);

-- Nor once the 48-hour window has closed.
select throws_ok(
  format($sql$select public.submit_feedback(%L, 4, 4, '{}', null, '{}')$sql$, :'old_event_id'::uuid),
  'feedback for this plan is not open right now',
  'feedback cannot be submitted once the window has closed'
);

-- Rating and host_rating are both required, 1-5.
select throws_ok(
  format($sql$select public.submit_feedback(%L, 0, 4, '{}', null, '{}')$sql$, :'recent_event_id'::uuid),
  'rating must be between 1 and 5',
  'rating out of range is rejected'
);
select throws_ok(
  format($sql$select public.submit_feedback(%L, 4, 6, '{}', null, '{}')$sql$, :'recent_event_id'::uuid),
  'host_rating must be between 1 and 5',
  'host_rating out of range is rejected'
);

-- The real, valid submission - attendee1 picks attendee2 (will be
-- mutual) and attendee3 (will stay one-directional) as "see again", and
-- also lists non_attendee_id, who was never actually there.
select is(
  (select rating from public.submit_feedback(
    :'recent_event_id'::uuid, 5, 4, array['buen ambiente', 'lo repetiría'], 'buena onda',
    array[:'attendee2_id'::uuid, :'attendee3_id'::uuid, :'non_attendee_id'::uuid]
  )),
  5,
  'a going attendee can submit feedback within the window'
);

select throws_ok(
  format($sql$select public.submit_feedback(%L, 3, 3, '{}', null, '{}')$sql$, :'recent_event_id'::uuid),
  'you already left feedback for this plan',
  'the same attendee cannot submit feedback twice'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.see_again_picks where event_id = :'recent_event_id'::uuid and rater_id = :'attendee1_id'::uuid and ratee_id = :'non_attendee_id'::uuid),
  0,
  'a "see again" pick naming someone who never attended is silently skipped'
);

select is(
  (select count(*)::int from public.see_again_picks where event_id = :'recent_event_id'::uuid and rater_id = :'attendee1_id'::uuid and ratee_id = :'attendee3_id'::uuid),
  1,
  'a "see again" pick naming a real attendee is stored even before it is known to be mutual'
);

-- attendee2 also picks attendee1 back - now mutual. attendee3 never picks anyone back.
call test_helpers.authenticate_as(:'attendee2_id'::uuid);
select public.submit_feedback(:'recent_event_id'::uuid, 4, 4, '{}', null, array[:'attendee1_id'::uuid]);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'attendee3_id'::uuid);
select public.submit_feedback(:'recent_event_id'::uuid, 3, 3, '{}', null, '{}');
call test_helpers.clear_authentication();

-- RLS: a pick is private - only the rater can read their own row directly.
call test_helpers.authenticate_as(:'attendee2_id'::uuid);
select is(
  (select count(*)::int from public.see_again_picks where event_id = :'recent_event_id'::uuid and rater_id = :'attendee1_id'::uuid),
  0,
  'a see-again pick is invisible to anyone but the person who made it'
);
call test_helpers.clear_authentication();

-- get_mutual_see_again(): only the reciprocated pick comes back.
call test_helpers.authenticate_as(:'attendee1_id'::uuid);
select is(
  (select array_agg(user_id order by user_id) from public.get_mutual_see_again(:'recent_event_id'::uuid)),
  array[:'attendee2_id'::uuid],
  'attendee1 only sees attendee2 as a mutual match - attendee3 never picked back'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'attendee3_id'::uuid);
select is(
  (select count(*)::int from public.get_mutual_see_again(:'recent_event_id'::uuid)),
  0,
  'attendee3 never picked attendee1 back, so there is no mutual match for them either'
);
call test_helpers.clear_authentication();

-- get_event_attendees(): the pool to pick "see again"s from.
call test_helpers.authenticate_as(:'attendee1_id'::uuid);
select is(
  (select count(*)::int from public.get_event_attendees(:'recent_event_id'::uuid)),
  2,
  'get_event_attendees lists the other going attendees, not the caller themself'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'non_attendee_id'::uuid);
select is(
  (select count(*)::int from public.get_event_attendees(:'recent_event_id'::uuid)),
  0,
  'a non-attendee gets no attendee list at all'
);
call test_helpers.clear_authentication();

-- feedback RLS: hosts never read an individual row, only the rater does.
call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select count(*)::int from public.feedback where event_id = :'recent_event_id'::uuid),
  0,
  'the host cannot read a single individual feedback row, even for their own event'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'attendee1_id'::uuid);
select is(
  (select count(*)::int from public.feedback where event_id = :'recent_event_id'::uuid and user_id = :'attendee1_id'::uuid),
  1,
  'an attendee can read their own feedback row'
);
select is(
  (select count(*)::int from public.feedback where event_id = :'recent_event_id'::uuid and user_id = :'attendee2_id'::uuid),
  0,
  'an attendee cannot read someone else''s feedback row'
);
call test_helpers.clear_authentication();

-- get_feedback_aggregate(): authorization and the 3-responses/24-hours gate.
call test_helpers.authenticate_as(:'attendee1_id'::uuid);
select throws_ok(
  format($sql$select public.get_feedback_aggregate(%L)$sql$, :'recent_event_id'::uuid),
  'only the host or organizers can see feedback results',
  'an attendee (not managing the event) cannot call get_feedback_aggregate'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select ready from public.get_feedback_aggregate(:'recent_event_id'::uuid)),
  false,
  'not ready yet: 3 responses exist, but it has not been 24 hours since the plan ended'
);
select is(
  (select response_count from public.get_feedback_aggregate(:'recent_event_id'::uuid)),
  null,
  'the response count itself stays hidden until the aggregate is ready'
);
call test_helpers.clear_authentication();

-- A plan that ended 25 hours ago with only 2 responses: enough time, not enough responses.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'dinner', 'cena con pocas respuestas', now() - interval '28 hours', now() - interval '25 hours', 10, 'published')
returning id as sparse_event_id \gset
insert into public.rsvps (event_id, user_id, status) values
  (:'sparse_event_id'::uuid, :'attendee1_id'::uuid, 'going'),
  (:'sparse_event_id'::uuid, :'attendee2_id'::uuid, 'going');
insert into public.feedback (event_id, user_id, rating, host_rating, tags) values
  (:'sparse_event_id'::uuid, :'attendee1_id'::uuid, 5, 5, array['buen ambiente']),
  (:'sparse_event_id'::uuid, :'attendee2_id'::uuid, 3, 3, array['buen ambiente']);

call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select ready from public.get_feedback_aggregate(:'sparse_event_id'::uuid)),
  false,
  'not ready: 24 hours have passed but there are only 2 responses'
);
call test_helpers.clear_authentication();

-- A plan that ended 25 hours ago with 3 responses: both conditions met.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'dinner', 'cena con resultados listos', now() - interval '28 hours', now() - interval '25 hours', 10, 'published')
returning id as ready_event_id \gset
insert into public.rsvps (event_id, user_id, status) values
  (:'ready_event_id'::uuid, :'attendee1_id'::uuid, 'going'),
  (:'ready_event_id'::uuid, :'attendee2_id'::uuid, 'going'),
  (:'ready_event_id'::uuid, :'attendee3_id'::uuid, 'going');
insert into public.feedback (event_id, user_id, rating, host_rating, tags) values
  (:'ready_event_id'::uuid, :'attendee1_id'::uuid, 5, 4, array['buen ambiente', 'lo repetiría']),
  (:'ready_event_id'::uuid, :'attendee2_id'::uuid, 3, 4, array['buen ambiente']),
  (:'ready_event_id'::uuid, :'attendee3_id'::uuid, 4, 4, array['mucha gente']);

call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select ready from public.get_feedback_aggregate(:'ready_event_id'::uuid)),
  true,
  'ready: 24 hours have passed and there are at least 3 responses'
);
select is(
  (select response_count from public.get_feedback_aggregate(:'ready_event_id'::uuid)),
  3,
  'the response count is revealed once ready'
);
select is(
  (select round(avg_rating, 2) from public.get_feedback_aggregate(:'ready_event_id'::uuid)),
  4.00,
  'the average plan rating is computed correctly'
);
select is(
  (select round(avg_host_rating, 2) from public.get_feedback_aggregate(:'ready_event_id'::uuid)),
  4.00,
  'the average host rating is computed correctly'
);
select is(
  (select (tag_counts ->> 'buen ambiente')::int from public.get_feedback_aggregate(:'ready_event_id'::uuid)),
  2,
  'tag counts are aggregated correctly across responses'
);
call test_helpers.clear_authentication();

-- An organizer (who manages every event in the community) can also see
-- aggregates once ready, not just the host themself.
call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is(
  (select ready from public.get_feedback_aggregate(:'ready_event_id'::uuid)),
  true,
  'an organizer can see aggregates too, same as the host'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
