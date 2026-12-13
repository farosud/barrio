-- Ticket 022: reliability and no-shows.
--
-- Covers: the no-show job (only after the check-in window closed, only
-- when the host actually ran check-in, only going RSVPs on published
-- plans, idempotent, a host's "sí vino" sticks), host marking (who may,
-- when, never self, never a checked-in person), the outcome rules
-- (attended / no-show / pending, cancelled plans never count, the 60-day
-- window), and privacy: a member can read only their own outcomes and
-- marks, the internal functions are not callable by API roles, and the
-- scout signal exposes only a 0..2 tier. Unique community slug pair
-- ('faro-test-022'/'faro-test-022-b') - never the seeded 'faro'.
begin;
select plan(65);

select test_helpers.create_community('faro-test-022') as faro_id \gset
select test_helpers.create_community('faro-test-022-b') as faro_b_id \gset

select test_helpers.create_user('rlhost022') as host_id \gset
select test_helpers.create_user('rlcohost022') as cohost_id \gset
select test_helpers.create_user('rlorganizer022') as organizer_id \gset
select test_helpers.create_user('rladmin022') as admin_id \gset
select test_helpers.create_user('rlmember022') as member_id \gset
select test_helpers.create_user('rlorganizerb022') as organizer_b_id \gset
select test_helpers.create_user('rlalma022') as a_id \gset
select test_helpers.create_user('rlbruno022') as b_id \gset
select test_helpers.create_user('rlcami022') as c_id \gset
select test_helpers.create_user('rlfede022') as f_id \gset
select test_helpers.create_user('rlgabi022') as g_id \gset
select test_helpers.create_user('rlwait022') as waiter_id \gset
select test_helpers.create_user('rlcancel022') as canceller_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'cohost_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'faro_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'a_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'b_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'c_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'f_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'g_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'waiter_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'canceller_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_b_id'::uuid, :'organizer_b_id'::uuid, 'organizer');

update public.profiles set display_name = 'Alma A' where user_id = :'a_id'::uuid;
update public.profiles set display_name = 'Bruno B' where user_id = :'b_id'::uuid;
update public.profiles set display_name = 'Cami C' where user_id = :'c_id'::uuid;
update public.profiles set display_name = 'Fede F' where user_id = :'f_id'::uuid;

-- Plans. The check-in window closes 3h after the end; the host marking
-- window runs from there to 24h after the end.

-- E1: ended 5h ago -> check-in closed 2h ago, marking open. The host ran
-- check-in (Alma is in). Bruno and Cami did not show up.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'asado con check-in', now() - interval '8 hours', now() - interval '5 hours', 50, 'published', 'in_person', 'club')
returning id as e1_id \gset
insert into public.event_cohosts (event_id, user_id) values (:'e1_id'::uuid, :'cohost_id'::uuid);

-- E2: ended 30h ago, nobody was checked in (host never used check-in);
-- marking closed 6h ago. Alma attended by default, Bruno was marked by the host.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'cena sin check-in', now() - interval '33 hours', now() - interval '30 hours', 50, 'published', 'in_person', 'club')
returning id as e2_id \gset

-- E3: ended 5h ago, nobody checked in, still inside the host's marking window.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'charla sin check-in', now() - interval '8 hours', now() - interval '5 hours', 50, 'published', 'in_person', 'club')
returning id as e3_id \gset

-- E4: cancelled, otherwise like E1 (someone checked in, others did not).
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan cancelado', now() - interval '8 hours', now() - interval '5 hours', 50, 'cancelled', 'in_person', 'club')
returning id as e4_id \gset

-- E5: ended 70 days ago - outside the 60-day reliability window, inside the job's 90-day lookback.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan viejo', now() - interval '70 days 3 hours', now() - interval '70 days', 50, 'published', 'in_person', 'club')
returning id as e5_id \gset

-- E6: happening now (check-in open): someone is in, Bruno is not (yet).
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan en curso', now() - interval '1 hour', now() + interval '1 hour', 50, 'published', 'in_person', 'club')
returning id as e6_id \gset

-- E7: ended 40h ago, host ran check-in (Alma in), Bruno did not come; the
-- job has not run yet, so the automatic mark is written "late".
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan con job tardío', now() - interval '43 hours', now() - interval '40 hours', 50, 'published', 'in_person', 'club')
returning id as e7_id \gset

-- E8: ended 4h ago in the OTHER community's calendar window - used to prove
-- an organizer of another community cannot mark.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'faro_b_id'::uuid, :'organizer_b_id'::uuid, 'casual_meetup', 'plan de otra comunidad', now() - interval '7 hours', now() - interval '4 hours', 50, 'published', 'in_person', 'club')
returning id as e8_id \gset

insert into public.rsvps (event_id, user_id, status, checked_in_at, check_in_method, checked_in_by) values
  (:'e1_id'::uuid, :'a_id'::uuid, 'going', now() - interval '7 hours', 'manual', :'host_id'::uuid);
insert into public.rsvps (event_id, user_id, status) values
  (:'e1_id'::uuid, :'b_id'::uuid, 'going'),
  (:'e1_id'::uuid, :'c_id'::uuid, 'going'),
  (:'e1_id'::uuid, :'canceller_id'::uuid, 'cancelled');
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'e1_id'::uuid, :'waiter_id'::uuid, 'waitlist', 1);

insert into public.rsvps (event_id, user_id, status) values
  (:'e2_id'::uuid, :'a_id'::uuid, 'going'),
  (:'e2_id'::uuid, :'b_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values
  (:'e3_id'::uuid, :'a_id'::uuid, 'going'),
  (:'e3_id'::uuid, :'f_id'::uuid, 'going'),
  (:'e3_id'::uuid, :'g_id'::uuid, 'going'),
  (:'e3_id'::uuid, :'host_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status, checked_in_at, check_in_method, checked_in_by) values
  (:'e4_id'::uuid, :'a_id'::uuid, 'going', now() - interval '7 hours', 'manual', :'host_id'::uuid);
insert into public.rsvps (event_id, user_id, status) values
  (:'e4_id'::uuid, :'b_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status, checked_in_at, check_in_method, checked_in_by) values
  (:'e5_id'::uuid, :'a_id'::uuid, 'going', now() - interval '70 days 2 hours', 'manual', :'host_id'::uuid);
insert into public.rsvps (event_id, user_id, status) values
  (:'e5_id'::uuid, :'b_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status, checked_in_at, check_in_method, checked_in_by) values
  (:'e6_id'::uuid, :'a_id'::uuid, 'going', now() - interval '30 minutes', 'manual', :'host_id'::uuid);
insert into public.rsvps (event_id, user_id, status) values
  (:'e6_id'::uuid, :'b_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status, checked_in_at, check_in_method, checked_in_by) values
  (:'e7_id'::uuid, :'a_id'::uuid, 'going', now() - interval '42 hours', 'manual', :'host_id'::uuid);
insert into public.rsvps (event_id, user_id, status) values
  (:'e7_id'::uuid, :'b_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'e8_id'::uuid, :'a_id'::uuid, 'going');

select id as e1_a_rsvp from public.rsvps where event_id = :'e1_id'::uuid and user_id = :'a_id'::uuid \gset
select id as e1_b_rsvp from public.rsvps where event_id = :'e1_id'::uuid and user_id = :'b_id'::uuid \gset
select id as e1_c_rsvp from public.rsvps where event_id = :'e1_id'::uuid and user_id = :'c_id'::uuid \gset
select id as e1_wait_rsvp from public.rsvps where event_id = :'e1_id'::uuid and user_id = :'waiter_id'::uuid \gset
select id as e1_cancel_rsvp from public.rsvps where event_id = :'e1_id'::uuid and user_id = :'canceller_id'::uuid \gset
select id as e2_a_rsvp from public.rsvps where event_id = :'e2_id'::uuid and user_id = :'a_id'::uuid \gset
select id as e2_b_rsvp from public.rsvps where event_id = :'e2_id'::uuid and user_id = :'b_id'::uuid \gset
select id as e3_a_rsvp from public.rsvps where event_id = :'e3_id'::uuid and user_id = :'a_id'::uuid \gset
select id as e3_f_rsvp from public.rsvps where event_id = :'e3_id'::uuid and user_id = :'f_id'::uuid \gset
select id as e3_g_rsvp from public.rsvps where event_id = :'e3_id'::uuid and user_id = :'g_id'::uuid \gset
select id as e3_host_rsvp from public.rsvps where event_id = :'e3_id'::uuid and user_id = :'host_id'::uuid \gset
select id as e4_b_rsvp from public.rsvps where event_id = :'e4_id'::uuid and user_id = :'b_id'::uuid \gset
select id as e5_b_rsvp from public.rsvps where event_id = :'e5_id'::uuid and user_id = :'b_id'::uuid \gset
select id as e6_b_rsvp from public.rsvps where event_id = :'e6_id'::uuid and user_id = :'b_id'::uuid \gset
select id as e7_a_rsvp from public.rsvps where event_id = :'e7_id'::uuid and user_id = :'a_id'::uuid \gset
select id as e7_b_rsvp from public.rsvps where event_id = :'e7_id'::uuid and user_id = :'b_id'::uuid \gset
select id as e8_a_rsvp from public.rsvps where event_id = :'e8_id'::uuid and user_id = :'a_id'::uuid \gset

-- A mark the host made on E2 while marking was still open ("a day ago"),
-- inserted directly the way an earlier mark_no_show() call would have left it.
insert into public.rsvp_no_shows (rsvp_id, source, marked_by, marked_at)
values (:'e2_b_rsvp'::uuid, 'host', :'host_id'::uuid, now() - interval '30 hours');

-- Pure helpers with fixed timestamps.
select is(
  public.no_show_mark_window('2026-01-01T20:00:00Z'::timestamptz, '2026-01-01T22:00:00Z'::timestamptz),
  tstzrange('2026-01-02T01:00:00Z'::timestamptz, '2026-01-02T22:00:00Z'::timestamptz, '[]'),
  'no_show_mark_window runs from check-in close (end + 3h) to end + 24h, inclusive'
);
select is(
  public.no_show_mark_window('2026-01-01T20:00:00Z'::timestamptz, null),
  tstzrange('2026-01-02T02:00:00Z'::timestamptz, '2026-01-02T23:00:00Z'::timestamptz, '[]'),
  'no_show_mark_window defaults the end to start + 3h like check-in and feedback'
);
select is(public.reliability_window(), interval '60 days', 'the reliability window is 60 days');

-- The job. E1: Bruno and Cami. E5 (70 days ago, inside the 90-day lookback):
-- Bruno. E7: Bruno. Not marked: E2/E3 (nobody was checked in), E4
-- (cancelled), E6 (check-in still open), anyone checked in, the waitlist
-- entry and the cancelled RSVP.
select is(public.mark_due_no_shows(now()), 4, 'the job marks going RSVPs with no check-in once check-in closed, only on plans where someone checked in');
select is(public.mark_due_no_shows(now()), 0, 'running the job again marks nothing (idempotent)');
select is(
  (select count(*)::int from public.rsvp_no_shows where rsvp_id in (:'e2_a_rsvp'::uuid, :'e3_a_rsvp'::uuid, :'e3_f_rsvp'::uuid, :'e4_b_rsvp'::uuid, :'e6_b_rsvp'::uuid, :'e1_a_rsvp'::uuid, :'e1_wait_rsvp'::uuid, :'e1_cancel_rsvp'::uuid, :'e7_a_rsvp'::uuid)),
  0,
  'no marks for plans with no check-ins, cancelled plans, open check-in, checked-in members, waitlist or cancelled RSVPs'
);
select is(
  (select source from public.rsvp_no_shows where rsvp_id = :'e1_b_rsvp'::uuid),
  'auto',
  'the job writes source auto'
);

-- Outcomes (internal function, called here as the unrestricted test role).
select is(
  (select count(*)::int from public.reliability_outcomes(:'b_id'::uuid, now()) where outcome = 'no_show'),
  3,
  'Bruno has three no-shows inside the window (E1 auto, E2 host, E7 auto); E5 is outside 60 days, E4 is cancelled, E6 is not decided'
);
select is(
  (select count(*)::int from public.reliability_outcomes(:'b_id'::uuid, now())),
  3,
  'Bruno has exactly three counted outcomes'
);
select is(
  (select count(*)::int from public.reliability_outcomes(:'a_id'::uuid, now()) where outcome = 'attended'),
  3,
  'Alma attended E1 and E7 (checked in) and E2 (no check-in on that plan, marking period over, not marked)'
);
select is(
  (select count(*)::int from public.reliability_outcomes(:'a_id'::uuid, now())),
  3,
  'Alma: E3 (marking still open), E4 (cancelled), E5 (outside the window), E6 (still running) and E8 (not over) are not counted'
);
select is(
  (select count(*)::int from public.reliability_outcomes(:'c_id'::uuid, now()) where outcome = 'no_show'),
  1,
  'Cami has one no-show before the host steps in'
);

-- Host marking: who may.
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format($sql$select * from public.mark_no_show(%L)$sql$, :'e3_f_rsvp'::uuid),
  'no podés marcar ausencias en este plan',
  'a plain member cannot mark a no-show'
);
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'a_id'::uuid);
select throws_ok(
  format($sql$select * from public.mark_no_show(%L)$sql$, :'e3_f_rsvp'::uuid),
  'no podés marcar ausencias en este plan',
  'a fellow attendee cannot mark a no-show'
);
select throws_ok(
  format($sql$select * from public.clear_no_show(%L)$sql$, :'e1_b_rsvp'::uuid),
  'no podés marcar ausencias en este plan',
  'a fellow attendee cannot clear a no-show'
);
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'organizer_b_id'::uuid);
select throws_ok(
  format($sql$select * from public.mark_no_show(%L)$sql$, :'e3_f_rsvp'::uuid),
  'no podés marcar ausencias en este plan',
  'an organizer of another community cannot mark a no-show'
);
call test_helpers.clear_authentication();

-- Host marking: when and whom.
call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format($sql$select * from public.mark_no_show(%L)$sql$, :'e6_b_rsvp'::uuid),
  'todavía no podés marcar ausencias: el check-in sigue abierto',
  'marking is refused while check-in is still open'
);
select throws_ok(
  format($sql$select * from public.mark_no_show(%L)$sql$, :'e2_a_rsvp'::uuid),
  'ya pasó el plazo para marcar ausencias',
  'marking is refused more than 24h after the plan ended'
);
select throws_ok(
  format($sql$select * from public.mark_no_show(%L)$sql$, :'e1_a_rsvp'::uuid),
  'esta persona ya hizo check-in',
  'a checked-in person cannot be marked'
);
select throws_ok(
  format($sql$select * from public.mark_no_show(%L)$sql$, :'e1_wait_rsvp'::uuid),
  'esta persona no está en la lista de "voy"',
  'a waitlisted person cannot be marked'
);
select throws_ok(
  format($sql$select * from public.mark_no_show(%L)$sql$, :'e3_host_rsvp'::uuid),
  'no podés marcarte a vos mismo',
  'a host cannot mark their own RSVP'
);
select throws_ok(
  format($sql$select * from public.mark_no_show(%L)$sql$, :'e4_b_rsvp'::uuid),
  'este plan no está disponible',
  'a cancelled plan cannot have no-shows'
);
select is(
  (select no_show from public.mark_no_show(:'e3_f_rsvp'::uuid)),
  true,
  'the host marks a no-show on a plan where check-in was not used'
);
select is(
  (select count(*)::int from public.mark_no_show(:'e3_f_rsvp'::uuid)),
  1,
  'marking the same person twice succeeds (idempotent)'
);
call test_helpers.clear_authentication();
select is(
  (select count(*)::int from public.rsvp_no_shows where rsvp_id = :'e3_f_rsvp'::uuid and source = 'host' and marked_by = :'host_id'::uuid and cleared_at is null),
  1,
  'one active host mark exists for Fede'
);
call test_helpers.authenticate_as(:'cohost_id'::uuid);
select is((select count(*)::int from public.mark_no_show(:'e1_b_rsvp'::uuid)), 1, 'a co-host can mark (already auto-marked: stays one active mark)');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is((select no_show from public.mark_no_show(:'e3_g_rsvp'::uuid)), true, 'an organizer can mark');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'admin_id'::uuid);
select is((select no_show from public.clear_no_show(:'e3_g_rsvp'::uuid)), false, 'an admin can clear a mark');
select is((select no_show from public.mark_no_show(:'e3_g_rsvp'::uuid)), true, 'a cleared mark can be set again');
call test_helpers.clear_authentication();

-- Clearing: "sí vino" sticks, even against the job.
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format($sql$select * from public.clear_no_show(%L)$sql$, :'e1_c_rsvp'::uuid),
  'no podés marcar ausencias en este plan',
  'a plain member cannot clear a no-show'
);
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format($sql$select * from public.clear_no_show(%L)$sql$, :'e1_a_rsvp'::uuid),
  'esta persona no está marcada como ausente',
  'clearing someone who is not marked fails'
);
select throws_ok(
  format($sql$select * from public.clear_no_show(%L)$sql$, :'e2_b_rsvp'::uuid),
  'ya pasó el plazo para marcar ausencias',
  'a host mark older than the window cannot be cleared'
);
select is((select no_show from public.clear_no_show(:'e1_c_rsvp'::uuid)), false, 'the host clears Cami''s automatic no-show (sí vino)');
select is((select no_show from public.clear_no_show(:'e7_b_rsvp'::uuid)), false, 'an automatic mark written late (job downtime) can still be cleared for 24h');
call test_helpers.clear_authentication();
select is(public.mark_due_no_shows(now()), 0, 'the job does not re-mark someone the host cleared');
select is(
  (select count(*)::int from public.reliability_outcomes(:'c_id'::uuid, now()) where outcome = 'attended'),
  1,
  'a cleared no-show counts as attended'
);
select is(
  (select count(*)::int from public.reliability_outcomes(:'c_id'::uuid, now()) where outcome = 'no_show'),
  0,
  'and no longer as a no-show'
);

-- Undo of a check-in is bounded too.
call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format($sql$select * from public.undo_check_in(%L)$sql$, :'e7_a_rsvp'::uuid),
  'ya pasó el plazo para deshacer este check-in',
  'a check-in cannot be undone more than 24h after the plan ended'
);
call test_helpers.clear_authentication();

-- Guest list shows no-show state to the host, nothing else new.
call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select no_show_source from public.get_checkin_guest_list(:'e1_id'::uuid) where user_id = :'b_id'::uuid),
  'auto',
  'the guest list shows Bruno as an automatic no-show'
);
select is(
  (select no_show from public.get_checkin_guest_list(:'e1_id'::uuid) where user_id = :'c_id'::uuid),
  false,
  'the guest list shows Cami as cleared'
);
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format($sql$select * from public.get_checkin_guest_list(%L)$sql$, :'e1_id'::uuid),
  'no podés ver la lista de este plan',
  'a plain member cannot read the guest list'
);
call test_helpers.clear_authentication();

-- Privacy: a member reads only their own outcomes and marks.
call test_helpers.authenticate_as(:'a_id'::uuid);
select is(
  (select count(*)::int from public.get_my_reliability_outcomes(now()) where outcome = 'no_show'),
  0,
  'Alma sees no no-shows - and none of Bruno''s rows'
);
select is((select count(*)::int from public.get_my_reliability_outcomes(now())), 3, 'Alma sees only her own three counted outcomes');
select is((select count(*)::int from public.rsvp_no_shows), 0, 'Alma cannot read anyone else''s no-show rows');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'b_id'::uuid);
select is(
  (select count(*)::int from public.get_my_reliability_outcomes(now()) where outcome = 'no_show'),
  2,
  'Bruno sees his own no-shows (E1 auto and E2 host; the E7 mark was cleared)'
);
select is((select count(*)::int from public.rsvp_no_shows), 4, 'Bruno can read his own mark rows (including the E5 one outside the window and the cleared E7 one)');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'member_id'::uuid);
select is((select count(*)::int from public.rsvp_no_shows), 0, 'a plain member reads no no-show rows');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'organizer_b_id'::uuid);
select is((select count(*)::int from public.rsvp_no_shows), 0, 'an organizer of another community reads no no-show rows');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'host_id'::uuid);
select ok((select count(*)::int from public.rsvp_no_shows) >= 1, 'the host reads the marks on the plans they manage');
call test_helpers.clear_authentication();

-- Writes only through the functions.
call test_helpers.authenticate_as(:'b_id'::uuid);
select throws_ok(
  format($sql$insert into public.rsvp_no_shows (rsvp_id, source) values (%L, 'auto')$sql$, :'e6_b_rsvp'::uuid),
  'new row violates row-level security policy for table "rsvp_no_shows"',
  'a member cannot insert a no-show row'
);
update public.rsvp_no_shows set cleared_at = now(), cleared_by = :'b_id'::uuid;
delete from public.rsvp_no_shows;
call test_helpers.clear_authentication();
select is(
  (select count(*)::int from public.rsvp_no_shows where cleared_at is null and rsvp_id in (:'e1_b_rsvp'::uuid, :'e2_b_rsvp'::uuid)),
  2,
  'a member cannot clear or delete their own no-shows directly'
);

-- Internal functions are not callable by API roles; the ones members use are.
select is(has_function_privilege('authenticated', 'public.reliability_outcomes(uuid, timestamptz)', 'execute'), false, 'authenticated cannot call reliability_outcomes (takes any user id)');
select is(has_function_privilege('anon', 'public.reliability_outcomes(uuid, timestamptz)', 'execute'), false, 'anon cannot call reliability_outcomes');
select is(has_function_privilege('authenticated', 'public.recent_no_show_tier(uuid, timestamptz)', 'execute'), false, 'authenticated cannot call recent_no_show_tier');
select is(has_function_privilege('authenticated', 'public.mark_due_no_shows(timestamptz)', 'execute'), false, 'authenticated cannot run the no-show job');
select is(has_function_privilege('service_role', 'public.mark_due_no_shows(timestamptz)', 'execute'), true, 'service_role can run the no-show job');
select is(has_function_privilege('authenticated', 'public._scout_signal_row(uuid, uuid, public.event_type, timestamptz)', 'execute'), false, 'authenticated cannot call _scout_signal_row directly');
select is(has_function_privilege('anon', 'public.get_my_reliability_outcomes(timestamptz)', 'execute'), false, 'anon cannot read reliability outcomes');

-- Scout: the no-show tier no longer reaches the scout preview at all
-- (Emi, 13 Dec 2026: drop it from scout ranking). recent_no_show_tier()
-- itself is kept for anything else that uses it.
select is(public.recent_no_show_tier(:'b_id'::uuid, now()), 2, 'two active no-shows in the window: tier 2');
select is(public.recent_no_show_tier(:'f_id'::uuid, now()), 1, 'one active no-show: tier 1');
select is(public.recent_no_show_tier(:'a_id'::uuid, now()), 0, 'none: tier 0');
select is(public.recent_no_show_tier(:'c_id'::uuid, now()), 0, 'a cleared no-show does not count: tier 0');
select is(
  (select array_agg(a.name order by a.name)
     from pg_proc p
     cross join lateral unnest(p.proargnames) as a(name)
    where p.oid = 'public.get_scout_signals(uuid, public.event_type, timestamptz)'::regprocedure
      and a.name like '%no_show%'),
  null::text[],
  'get_scout_signals returns no no-show column'
);
select is(
  (select array_agg(a.name order by a.name)
     from pg_proc p
     cross join lateral unnest(p.proargnames) as a(name)
    where p.oid = 'public._scout_signal_row(uuid, uuid, public.event_type, timestamptz)'::regprocedure
      and a.name like '%no_show%'),
  null::text[],
  '_scout_signal_row returns no no-show column'
);
call test_helpers.authenticate_as(:'host_id'::uuid);
select ok(
  (select count(*) from public.get_scout_signals(:'faro_id'::uuid, 'casual_meetup', now() + interval '2 days') where user_id = :'b_id'::uuid) = 1,
  'a member with no-shows still shows up in the scout preview'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
