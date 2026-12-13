-- Ticket 010: enqueue_due_reminders() - idempotent (running twice inserts
-- nothing new), the 24h/2h windows, waitlisted RSVPs excluded, and the
-- feedback_request fired via ticket 009's own event_effective_end_at().
-- Unique fixture slug ('faro-test-010a'), never 'faro' or 'faro-test'.
begin;
select plan(11);

select test_helpers.create_community('faro-test-010a') as faro_id \gset

select test_helpers.create_user('rem24h') as member_24h \gset
select test_helpers.create_user('rem2h') as member_2h \gset
select test_helpers.create_user('remfar') as member_far \gset
select test_helpers.create_user('remwaitlist') as member_waitlist \gset
select test_helpers.create_user('remfeedback') as member_feedback \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'member_24h'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'member_2h'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'member_far'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'member_waitlist'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'member_feedback'::uuid, 'member');

-- Starts in 23h - inside the 24h window, outside the 2h one.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'member_24h'::uuid, 'casual_meetup', 'en 23 horas', now() + interval '23 hours', 10, 'published')
returning id as event_24h \gset

-- Starts in 90 minutes - inside both windows at once.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'member_2h'::uuid, 'casual_meetup', 'en 90 minutos', now() + interval '90 minutes', 10, 'published')
returning id as event_2h \gset

-- Starts in 30h - outside both windows.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'member_far'::uuid, 'casual_meetup', 'en 30 horas', now() + interval '30 hours', 10, 'published')
returning id as event_far \gset

-- Starts in 1h, but member_waitlist's RSVP is 'waitlist', not 'going'.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'member_waitlist'::uuid, 'casual_meetup', 'lleno, en 1 hora', now() + interval '1 hour', 1, 'published')
returning id as event_waitlist \gset

-- Already ended (started 5h ago with no explicit end_at - the default 3h duration means it ended 2h ago).
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'member_feedback'::uuid, 'casual_meetup', 'ya terminó', now() - interval '5 hours', 10, 'published')
returning id as event_ended \gset

insert into public.rsvps (event_id, user_id, status) values
  (:'event_24h'::uuid, :'member_24h'::uuid, 'going'),
  (:'event_2h'::uuid, :'member_2h'::uuid, 'going'),
  (:'event_far'::uuid, :'member_far'::uuid, 'going'),
  (:'event_waitlist'::uuid, :'member_waitlist'::uuid, 'waitlist'),
  (:'event_ended'::uuid, :'member_feedback'::uuid, 'going');

create temporary table first_run as select * from public.enqueue_due_reminders(now());

select is((select inserted_count from first_run where kind = 'reminder_24h'), 2, 'the 23h and 90min events both get a 24h reminder');
select is((select inserted_count from first_run where kind = 'reminder_2h'), 1, 'only the 90-minute event gets a 2h reminder');
select is((select inserted_count from first_run where kind = 'feedback_request'), 1, 'the already-ended event gets a feedback request');

select is(
  (select count(*)::int from public.notifications where user_id = :'member_24h'::uuid and type = 'reminder_24h'),
  1,
  'member_24h has exactly one 24h reminder notification'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'member_2h'::uuid and type = 'reminder_2h'),
  1,
  'member_2h has exactly one 2h reminder notification'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'member_far'::uuid),
  0,
  'the far-away event never produced any notification'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'member_waitlist'::uuid),
  0,
  'a waitlisted RSVP gets no reminder at all'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'member_feedback'::uuid and type = 'feedback_request'),
  1,
  'member_feedback has exactly one feedback request notification'
);

-- Idempotency: running the exact same job again, for the exact same instant, inserts nothing new.
select is(
  (select coalesce(sum(inserted_count), 0)::int from public.enqueue_due_reminders(now())),
  0,
  'running the job again for the same instant inserts zero new rows across every kind'
);

-- member_24h has 1 (reminder_24h), member_2h has 2 (it's inside both windows at once - reminder_24h and reminder_2h), member_feedback has 1 (feedback_request) = 4.
select is(
  (select count(*)::int from public.notifications where user_id in (:'member_24h'::uuid, :'member_2h'::uuid, :'member_feedback'::uuid)),
  4,
  'the total notification count is unchanged after the repeat run'
);

select is(
  (select count(*)::int from public.notifications),
  (select count(distinct dedupe_key)::int from public.notifications where dedupe_key is not null),
  'every notification has a unique dedupe_key - the partial unique index actually holds'
);

select * from finish();
rollback;
