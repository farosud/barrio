-- Ticket 012: get_scout_signals()/create_scout_invites() - opted-out
-- members never appear or get invited, the weekly cap is enforced, a
-- blocked member is excluded, reasons match the honest priority order
-- (interest+attendance > interest alone > attendance alone > availability
-- alone), invite visibility starts 'pending' and only becomes 'visible'
-- once the event is actually published (immediately, or later through
-- ticket 007's decide_approval()), and a 'scout' audience event is hidden
-- from everyone but its host/managers/invitees. Uses a unique community
-- slug ('faro-test-012') - never 'faro' or the shared 'faro-test'.
begin;
select plan(32);

select test_helpers.create_community('faro-test-012') as faro_id \gset

select test_helpers.create_user('scouthost012') as host_id \gset
select test_helpers.create_user('scoutmemberhost012') as member_host_id \gset
select test_helpers.create_user('scoutorganizer012') as organizer_id \gset
select test_helpers.create_user('scoutother012') as other_member_id \gset
select test_helpers.create_user('scoutinterest012') as candidate_interest_id \gset
select test_helpers.create_user('scoutinterest2012') as candidate_interest2_id \gset
select test_helpers.create_user('scoutattended012') as candidate_attended_id \gset
select test_helpers.create_user('scoutavail012') as candidate_availfit_id \gset
select test_helpers.create_user('scoutoptedout012') as candidate_optedout_id \gset
select test_helpers.create_user('scoutatcap012') as candidate_atcap_id \gset
select test_helpers.create_user('scoutblocked012') as candidate_blocked_id \gset
select test_helpers.create_user('scoutrandom012') as random_member_id \gset
select test_helpers.create_user('scoutoutsider012') as outsider_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'trusted_host');
select test_helpers.add_membership(:'faro_id'::uuid, :'member_host_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'other_member_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'candidate_interest_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'candidate_interest2_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'candidate_attended_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'candidate_availfit_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'candidate_optedout_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'candidate_atcap_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'candidate_blocked_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'random_member_id'::uuid, 'member');
-- scoutoutsider012 is deliberately left out of faro_id.

-- Signals: candidate_interest_id shares the "cenas con gente nueva"
-- interest with a dinner plan; candidate_attended_id has none but went to
-- a past dinner in this community; candidate_availfit_id has none of that
-- but is free at the slot the plan is scheduled for.
update public.profiles set interests = array['cenas con gente nueva']
  where user_id in (
    :'candidate_interest_id'::uuid, :'candidate_interest2_id'::uuid, :'candidate_optedout_id'::uuid,
    :'candidate_atcap_id'::uuid, :'candidate_blocked_id'::uuid
  );

update public.profile_private set scout_suggestions_enabled = false where user_id = :'candidate_optedout_id'::uuid;
update public.profile_private set availability = '{"sábados a la noche": true}'::jsonb where user_id = :'candidate_availfit_id'::uuid;

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'other_member_id'::uuid, 'dinner', 'cena pasada de referencia', now() - interval '10 days', 10, 'published')
returning id as past_event_id \gset
insert into public.rsvps (event_id, user_id, status) values (:'past_event_id'::uuid, :'candidate_attended_id'::uuid, 'going');

-- Pre-fill candidate_atcap_id's weekly cap (2) with two unrelated invites
-- from filler events, inserted directly - what create_scout_invites() is
-- about to try is a third.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, audience)
values (:'faro_id'::uuid, :'host_id'::uuid, 'dinner', 'filler uno', now() + interval '1 day', 10, 'published', 'scout')
returning id as filler1_id \gset
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, audience)
values (:'faro_id'::uuid, :'host_id'::uuid, 'dinner', 'filler dos', now() + interval '1 day', 10, 'published', 'scout')
returning id as filler2_id \gset
insert into public.event_invites (event_id, user_id, reason, status) values
  (:'filler1_id'::uuid, :'candidate_atcap_id'::uuid, 'filler reason uno', 'visible'),
  (:'filler2_id'::uuid, :'candidate_atcap_id'::uuid, 'filler reason dos', 'visible');

insert into public.blocks (blocker_id, blocked_id) values (:'host_id'::uuid, :'candidate_blocked_id'::uuid);

-- The main scout event: a Saturday 21:00 Mendoza dinner, published right
-- away (trusted_host), so availability_slot_for() buckets it as "sábados
-- a la noche" - exactly what candidate_availfit_id marked available.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, audience)
values (:'faro_id'::uuid, :'host_id'::uuid, 'dinner', 'cena scout de prueba', '2026-12-19 21:00:00-03', 8, 'published', 'scout')
returning id as main_event_id \gset
insert into public.approvals (event_id, status) values (:'main_event_id'::uuid, 'not_required');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status, audience)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'asado para todos', now() + interval '2 days', 40, 'published', 'everyone')
returning id as everyone_event_id \gset
insert into public.approvals (event_id, status) values (:'everyone_event_id'::uuid, 'not_required');

-- get_scout_signals(): raw signals, called as the host.
call test_helpers.authenticate_as(:'host_id'::uuid);

select ok(
  (select 'cenas con gente nueva' = any(interests) from public.get_scout_signals(:'faro_id'::uuid, 'dinner', '2026-12-19 21:00:00-03') where user_id = :'candidate_interest_id'::uuid),
  'get_scout_signals reports the shared interest'
);

select is(
  (select attended_type_count from public.get_scout_signals(:'faro_id'::uuid, 'dinner', '2026-12-19 21:00:00-03') where user_id = :'candidate_attended_id'::uuid),
  1,
  'get_scout_signals counts the past dinner attendance'
);

select ok(
  (select availability_fit from public.get_scout_signals(:'faro_id'::uuid, 'dinner', '2026-12-19 21:00:00-03') where user_id = :'candidate_availfit_id'::uuid),
  'get_scout_signals reports the availability fit for this slot'
);

select is(
  (select scout_enabled from public.get_scout_signals(:'faro_id'::uuid, 'dinner', '2026-12-19 21:00:00-03') where user_id = :'candidate_optedout_id'::uuid),
  false,
  'get_scout_signals still reports the opted-out member, with scout_enabled false'
);

select ok(
  (select recent_invite_count >= 2 from public.get_scout_signals(:'faro_id'::uuid, 'dinner', '2026-12-19 21:00:00-03') where user_id = :'candidate_atcap_id'::uuid),
  'get_scout_signals reports the pre-filled weekly invite count'
);

select is(
  (select count(*)::int from public.get_scout_signals(:'faro_id'::uuid, 'dinner', '2026-12-19 21:00:00-03') where user_id = :'candidate_blocked_id'::uuid),
  0,
  'get_scout_signals never returns a member blocked by the caller'
);

select is(
  (select count(*)::int from public.get_scout_signals(:'faro_id'::uuid, 'dinner', '2026-12-19 21:00:00-03') where user_id = :'host_id'::uuid),
  0,
  'get_scout_signals never returns the caller themself'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is(
  (select count(*)::int from public.get_scout_signals(:'faro_id'::uuid, 'dinner', '2026-12-19 21:00:00-03')),
  0,
  'get_scout_signals returns nothing for a non-member caller'
);
call test_helpers.clear_authentication();

-- create_scout_invites(): guard rails.
call test_helpers.authenticate_as(:'other_member_id'::uuid);
select throws_ok(
  format($sql$select public.create_scout_invites(%L, array[%L]::uuid[])$sql$, :'main_event_id'::uuid, :'candidate_interest_id'::uuid),
  'only the host can scout invite for this event',
  'only the event''s own host can store scout invites'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format($sql$select public.create_scout_invites(%L, array[%L]::uuid[])$sql$, :'everyone_event_id'::uuid, :'candidate_interest_id'::uuid),
  'this event does not use the scout audience',
  'create_scout_invites refuses an "everyone" audience event'
);

-- The real call: every candidate at once, including ones that must be skipped.
select public.create_scout_invites(
  :'main_event_id'::uuid,
  array[
    :'candidate_interest_id'::uuid, :'candidate_attended_id'::uuid, :'candidate_availfit_id'::uuid,
    :'candidate_optedout_id'::uuid, :'candidate_atcap_id'::uuid, :'candidate_blocked_id'::uuid,
    :'outsider_id'::uuid, :'host_id'::uuid
  ]
);

select is(
  (select count(*)::int from public.event_invites where event_id = :'main_event_id'::uuid),
  3,
  'only the three eligible candidates were actually invited'
);

select is(
  (select reason from public.event_invites where event_id = :'main_event_id'::uuid and user_id = :'candidate_interest_id'::uuid),
  'le gusta cenas con gente nueva',
  'the shared-interest reason is honest and specific'
);

select is(
  (select reason from public.event_invites where event_id = :'main_event_id'::uuid and user_id = :'candidate_attended_id'::uuid),
  'fue a 1 planes de cena en faro',
  'the past-attendance reason names a real count'
);

select is(
  (select reason from public.event_invites where event_id = :'main_event_id'::uuid and user_id = :'candidate_availfit_id'::uuid),
  'tiene disponibilidad para este horario',
  'the availability-only reason never claims an interest or attendance'
);

select is(
  (select status::text from public.event_invites where event_id = :'main_event_id'::uuid and user_id = :'candidate_interest_id'::uuid),
  'visible',
  'an invite for an already-published event is visible right away'
);

select is(
  (select count(*)::int from public.event_invites where event_id = :'main_event_id'::uuid and user_id = :'candidate_optedout_id'::uuid),
  0,
  'an opted-out member is never invited, even when explicitly listed'
);

select is(
  (select count(*)::int from public.event_invites where event_id = :'main_event_id'::uuid and user_id = :'candidate_atcap_id'::uuid),
  0,
  'a member already at the weekly cap is never invited'
);

select is(
  (select count(*)::int from public.event_invites where event_id = :'main_event_id'::uuid and user_id = :'candidate_blocked_id'::uuid),
  0,
  'a member blocked by the host is never invited'
);

-- Re-running with the same list is a no-op, not a duplicate.
select public.create_scout_invites(:'main_event_id'::uuid, array[:'candidate_interest_id'::uuid]);
select is(
  (select count(*)::int from public.event_invites where event_id = :'main_event_id'::uuid),
  3,
  'inviting the same member again does not duplicate the row'
);
call test_helpers.clear_authentication();

-- notifications has no "host of the event" exception in its own RLS
-- policy (only the owner reads their own row) - check as the superuser
-- connection (bypasses RLS), same as every other direct table assertion
-- in this file that isn't about RLS itself.
select is(
  (select count(*)::int from public.notifications where type = 'scout_invite' and user_id = :'candidate_interest_id'::uuid),
  1,
  'an invited member gets an in-app notification row'
);

-- events RLS: a 'scout' audience event is hidden from everyone but its
-- host/managers/invitees, even once published - "everyone" is unaffected.
call test_helpers.authenticate_as(:'candidate_interest_id'::uuid);
select is(
  (select count(*)::int from public.events where id = :'main_event_id'::uuid),
  1,
  'an invited member can see the published scout event'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'random_member_id'::uuid);
select is(
  (select count(*)::int from public.events where id = :'main_event_id'::uuid),
  0,
  'a member who was never invited cannot see a published scout event'
);
select is(
  (select count(*)::int from public.events where id = :'everyone_event_id'::uuid),
  1,
  'an "everyone" audience event is visible to every member, exactly as before'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is(
  (select count(*)::int from public.events where id = :'main_event_id'::uuid),
  1,
  'an organizer can always see the event they manage, scout or not'
);
call test_helpers.clear_authentication();

-- Pending-approval scout events: invite starts 'pending' and is hidden
-- from the invitee (and the event itself) until decide_approval() flips it.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, audience)
values (:'faro_id'::uuid, :'member_host_id'::uuid, 'dinner', 'cena a aprobar', now() + interval '3 days', 8, 'pending_approval', 'scout')
returning id as pending_event_id \gset
insert into public.approvals (event_id, status) values (:'pending_event_id'::uuid, 'pending');

call test_helpers.authenticate_as(:'member_host_id'::uuid);
select public.create_scout_invites(:'pending_event_id'::uuid, array[:'candidate_interest_id'::uuid]);
call test_helpers.clear_authentication();

select is(
  (select status::text from public.event_invites where event_id = :'pending_event_id'::uuid and user_id = :'candidate_interest_id'::uuid),
  'pending',
  'an invite for an event awaiting approval starts pending'
);

call test_helpers.authenticate_as(:'candidate_interest_id'::uuid);
select is(
  (select count(*)::int from public.event_invites where event_id = :'pending_event_id'::uuid and user_id = :'candidate_interest_id'::uuid),
  0,
  'the invitee cannot read their own pending invite yet'
);
select is(
  (select count(*)::int from public.events where id = :'pending_event_id'::uuid),
  0,
  'the invitee cannot see the event itself before it is approved'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select public.decide_approval(:'pending_event_id'::uuid, 'approve');
call test_helpers.clear_authentication();

select is(
  (select status::text from public.event_invites where event_id = :'pending_event_id'::uuid and user_id = :'candidate_interest_id'::uuid),
  'visible',
  'approving the event flips its pending invites to visible'
);

call test_helpers.authenticate_as(:'candidate_interest_id'::uuid);
select is(
  (select count(*)::int from public.event_invites where event_id = :'pending_event_id'::uuid and user_id = :'candidate_interest_id'::uuid),
  1,
  'the invitee can read their invite once it is visible'
);
select is(
  (select count(*)::int from public.events where id = :'pending_event_id'::uuid),
  1,
  'the invitee can see the event once it is published'
);
call test_helpers.clear_authentication();

-- A declined proposal's invites are revoked, not left pending forever.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, audience)
values (:'faro_id'::uuid, :'member_host_id'::uuid, 'dinner', 'cena que van a rechazar', now() + interval '3 days', 8, 'pending_approval', 'scout')
returning id as rejected_event_id \gset
insert into public.approvals (event_id, status) values (:'rejected_event_id'::uuid, 'pending');

-- candidate_interest2_id, not candidate_interest_id, which has already
-- used up its weekly cap on the two invites above.
call test_helpers.authenticate_as(:'member_host_id'::uuid);
select public.create_scout_invites(:'rejected_event_id'::uuid, array[:'candidate_interest2_id'::uuid]);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select public.decide_approval(:'rejected_event_id'::uuid, 'decline', 'no por ahora');
call test_helpers.clear_authentication();

select is(
  (select status::text from public.event_invites where event_id = :'rejected_event_id'::uuid and user_id = :'candidate_interest2_id'::uuid),
  'revoked',
  'rejecting the event revokes its pending invites instead of leaving them pending'
);

call test_helpers.authenticate_as(:'candidate_interest2_id'::uuid);
select is(
  (select count(*)::int from public.event_invites where event_id = :'rejected_event_id'::uuid and user_id = :'candidate_interest2_id'::uuid),
  0,
  'a revoked invite is never visible to the invitee either'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
