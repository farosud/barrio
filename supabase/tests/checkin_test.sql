-- Ticket 020: QR check-in and attendance.
--
-- Covers: who may check in (host/co-host/organizer/admin yes; a plain
-- member, a fellow attendee, and an organizer of a different community
-- no), token validity (wrong event/tampered/unknown/non-going all
-- collapse into one generic "invalid" error), idempotency (by token and
-- by manual check-in), undo, the check-in window's two closed edges,
-- cancelled events, the token table's lockdown (members can read only
-- their own token, can never write checked_in_at/check_in_method/the
-- token table directly), the block rule on the manual guest list, and
-- that the check-in functions return nothing beyond
-- rsvp_id/display_name/already_checked_in/checked_in_at. Uses a unique
-- community slug pair ('faro-test-020'/'faro-test-020-b') - never the
-- seeded 'faro' or the shared 'faro-test'.
begin;
select plan(42);

select test_helpers.create_community('faro-test-020') as faro_id \gset
select test_helpers.create_community('faro-test-020-b') as faro_b_id \gset

select test_helpers.create_user('cihost020') as host_id \gset
select test_helpers.create_user('cicohost020') as cohost_id \gset
select test_helpers.create_user('ciorganizer020') as organizer_id \gset
select test_helpers.create_user('ciadmin020') as admin_id \gset
select test_helpers.create_user('cimember020') as member_id \gset
select test_helpers.create_user('ciorganizerb020') as organizer_b_id \gset

select test_helpers.create_user('cigoerhost020') as goer_host_id \gset
select test_helpers.create_user('cigoercohost020') as goer_cohost_id \gset
select test_helpers.create_user('cigoerorg020') as goer_org_id \gset
select test_helpers.create_user('cigoeradmin020') as goer_admin_id \gset
select test_helpers.create_user('cigoermember020') as goer_denied_id \gset
select test_helpers.create_user('cigoerattendee020') as goer_attendee_id \gset
select test_helpers.create_user('cigoershape020') as goer_shape_id \gset
select test_helpers.create_user('cigoer2020') as goer_other_event_id \gset
select test_helpers.create_user('ciwaitlist020') as waitlist_id \gset
select test_helpers.create_user('cimaybe020') as maybe_id \gset
select test_helpers.create_user('cicancelledrsvp020') as cancelled_rsvp_id \gset
select test_helpers.create_user('ciblocked020') as blocked_attendee_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'cohost_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'faro_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'goer_host_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'goer_cohost_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'goer_org_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'goer_admin_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'goer_denied_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'goer_attendee_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'goer_shape_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'goer_other_event_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'waitlist_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'maybe_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'cancelled_rsvp_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'blocked_attendee_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_b_id'::uuid, :'organizer_b_id'::uuid, 'organizer');

update public.profiles set display_name = 'Goer Host' where user_id = :'goer_host_id'::uuid;
update public.profiles set display_name = 'Goer Blocked' where user_id = :'blocked_attendee_id'::uuid;

-- Open now: started a moment ago, ends in an hour - well inside the
-- 2h-before/3h-after window.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'asado abierto', now() - interval '5 minutes', now() + interval '1 hour', 50, 'published', 'in_person', 'club')
returning id as event_id \gset

insert into public.event_cohosts (event_id, user_id) values (:'event_id'::uuid, :'cohost_id'::uuid);

-- A second open event, used only for the "token from another event" check.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'otro asado', now() - interval '5 minutes', now() + interval '1 hour', 50, 'published', 'in_person', 'club')
returning id as event_other_id \gset

-- Hasn't opened yet: starts in 5 hours (window opens at +3h).
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'asado futuro', now() + interval '5 hours', 50, 'published', 'in_person', 'club')
returning id as event_future_id \gset

-- Already closed: ended 9 hours ago (window closed 6 hours ago).
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'asado de ayer', now() - interval '10 hours', now() - interval '9 hours', 50, 'published', 'in_person', 'club')
returning id as event_past_id \gset

-- Cancelled, but otherwise "open" by time - isolates the cancelled check
-- from the window check.
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'asado cancelado', now() - interval '5 minutes', now() + interval '1 hour', 50, 'cancelled', 'in_person', 'club')
returning id as event_cancelled_id \gset

insert into public.rsvps (event_id, user_id, status) values
  (:'event_id'::uuid, :'goer_host_id'::uuid, 'going'),
  (:'event_id'::uuid, :'goer_cohost_id'::uuid, 'going'),
  (:'event_id'::uuid, :'goer_org_id'::uuid, 'going'),
  (:'event_id'::uuid, :'goer_admin_id'::uuid, 'going'),
  (:'event_id'::uuid, :'goer_denied_id'::uuid, 'going'),
  (:'event_id'::uuid, :'goer_attendee_id'::uuid, 'going'),
  (:'event_id'::uuid, :'goer_shape_id'::uuid, 'going'),
  (:'event_id'::uuid, :'blocked_attendee_id'::uuid, 'going');

insert into public.rsvps (event_id, user_id, status) values (:'event_other_id'::uuid, :'goer_other_event_id'::uuid, 'going')
returning id as other_event_rsvp_id \gset

insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'event_id'::uuid, :'waitlist_id'::uuid, 'waitlist', 1)
returning id as waitlist_only_rsvp_id \gset

insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'maybe_id'::uuid, 'maybe')
returning id as maybe_rsvp_id \gset

insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'cancelled_rsvp_id'::uuid, 'cancelled')
returning id as cancelled_rsvp_rsvp_id \gset

insert into public.rsvps (event_id, user_id, status) values (:'event_future_id'::uuid, :'goer_host_id'::uuid, 'going')
returning id as future_rsvp_id \gset

insert into public.rsvps (event_id, user_id, status) values (:'event_past_id'::uuid, :'goer_host_id'::uuid, 'going')
returning id as past_rsvp_id \gset

insert into public.rsvps (event_id, user_id, status) values (:'event_cancelled_id'::uuid, :'goer_host_id'::uuid, 'going')
returning id as cancelled_event_rsvp_id \gset

select id as goer_host_rsvp_id from public.rsvps where event_id = :'event_id'::uuid and user_id = :'goer_host_id'::uuid \gset
select id as goer_cohost_rsvp_id from public.rsvps where event_id = :'event_id'::uuid and user_id = :'goer_cohost_id'::uuid \gset
select id as goer_org_rsvp_id from public.rsvps where event_id = :'event_id'::uuid and user_id = :'goer_org_id'::uuid \gset
select id as goer_admin_rsvp_id from public.rsvps where event_id = :'event_id'::uuid and user_id = :'goer_admin_id'::uuid \gset
select id as goer_denied_rsvp_id from public.rsvps where event_id = :'event_id'::uuid and user_id = :'goer_denied_id'::uuid \gset
select id as goer_attendee_rsvp_id from public.rsvps where event_id = :'event_id'::uuid and user_id = :'goer_attendee_id'::uuid \gset
select id as goer_shape_rsvp_id from public.rsvps where event_id = :'event_id'::uuid and user_id = :'goer_shape_id'::uuid \gset
select id as blocked_attendee_rsvp_id from public.rsvps where event_id = :'event_id'::uuid and user_id = :'blocked_attendee_id'::uuid \gset

-- checkin_window(): exact math with fixed literal timestamps, independent of now().
select is(
  public.checkin_window('2026-01-01T20:00:00Z'::timestamptz, '2026-01-01T22:00:00Z'::timestamptz),
  tstzrange('2026-01-01T18:00:00Z'::timestamptz, '2026-01-02T01:00:00Z'::timestamptz, '[]'),
  'checkin_window spans 2h before start to 3h after end, inclusive on both edges'
);

select is(
  public.checkin_window('2026-01-01T20:00:00Z'::timestamptz, null),
  tstzrange('2026-01-01T18:00:00Z'::timestamptz, '2026-01-02T02:00:00Z'::timestamptz, '[]'),
  'checkin_window defaults the end to start + 3h (ticket 009''s default) when end_at is null'
);

-- The host, a co-host, an organizer and an admin can each check in a
-- going attendee manually.
call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select display_name from public.check_in_rsvp(:'goer_host_rsvp_id'::uuid)),
  'Goer Host',
  'the host can check in a going attendee by name'
);
call test_helpers.clear_authentication();

select is(
  (select check_in_method from public.rsvps where id = :'goer_host_rsvp_id'::uuid),
  'manual',
  'the check-in method is recorded as manual'
);
select is(
  (select checked_in_by from public.rsvps where id = :'goer_host_rsvp_id'::uuid),
  :'host_id'::uuid,
  'checked_in_by records the host who did the check-in'
);

call test_helpers.authenticate_as(:'cohost_id'::uuid);
select is(
  (select already_checked_in from public.check_in_rsvp(:'goer_cohost_rsvp_id'::uuid)),
  false,
  'a co-host can check in a going attendee'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is(
  (select already_checked_in from public.check_in_rsvp(:'goer_org_rsvp_id'::uuid)),
  false,
  'a community organizer can check in a going attendee'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'admin_id'::uuid);
select is(
  (select already_checked_in from public.check_in_rsvp(:'goer_admin_rsvp_id'::uuid)),
  false,
  'a community admin can check in a going attendee'
);
call test_helpers.clear_authentication();

-- A plain member who does not manage this event cannot check anyone in.
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format($sql$select public.check_in_rsvp(%L)$sql$, :'goer_denied_rsvp_id'::uuid),
  'no podés hacer check-in en este plan',
  'a plain member cannot check in an attendee'
);
call test_helpers.clear_authentication();

-- Nor can a fellow going attendee who isn't a manager either.
call test_helpers.authenticate_as(:'goer_attendee_id'::uuid);
select throws_ok(
  format($sql$select public.check_in_rsvp(%L)$sql$, :'goer_denied_rsvp_id'::uuid),
  'no podés hacer check-in en este plan',
  'another going attendee (not a manager) cannot check in a fellow attendee'
);
call test_helpers.clear_authentication();

-- Nor can an organizer of an entirely different community.
call test_helpers.authenticate_as(:'organizer_b_id'::uuid);
select throws_ok(
  format($sql$select public.check_in_rsvp(%L)$sql$, :'goer_denied_rsvp_id'::uuid),
  'no podés hacer check-in en este plan',
  'an organizer of another community cannot check in this event''s attendees'
);
call test_helpers.clear_authentication();

-- "mi entrada": only a going attendee can mint their own token.
call test_helpers.authenticate_as(:'goer_shape_id'::uuid);
select isnt(
  (select public.get_or_create_my_checkin_token(:'event_id'::uuid)),
  null,
  'a going attendee can get a check-in token'
);

select is(
  (select public.get_or_create_my_checkin_token(:'event_id'::uuid)),
  (select token from public.rsvp_checkin_tokens where rsvp_id = :'goer_shape_rsvp_id'::uuid),
  'asking twice returns the same token rather than minting a new one'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format($sql$select public.get_or_create_my_checkin_token(%L)$sql$, :'event_id'::uuid),
  'necesitás estar yendo a este plan para tener una entrada',
  'a member who is not going cannot get a check-in token for this plan'
);
call test_helpers.clear_authentication();

-- A valid token, scanned by the host, checks the attendee in - and the
-- function returns only rsvp_id/display_name/already_checked_in/checked_in_at.
select token as shape_token from public.rsvp_checkin_tokens where rsvp_id = :'goer_shape_rsvp_id'::uuid \gset

call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select array_agg(k order by k)
     from public.check_in_by_token(:'event_id'::uuid, :'shape_token') r,
          lateral jsonb_object_keys(to_jsonb(r)) as k),
  array['already_checked_in', 'checked_in_at', 'display_name', 'rsvp_id']::text[],
  'check_in_by_token returns only rsvp_id, display_name, already_checked_in and checked_in_at'
);
call test_helpers.clear_authentication();

-- Idempotent token-based check-in: scanning the same valid token twice
-- records one check-in, not two, and never overwrites the first timestamp.
call test_helpers.authenticate_as(:'goer_org_id'::uuid);
select public.get_or_create_my_checkin_token(:'event_id'::uuid);
call test_helpers.clear_authentication();
select token as org_token from public.rsvp_checkin_tokens where rsvp_id = :'goer_org_rsvp_id'::uuid \gset

-- Undo first, since this attendee was already checked in by the
-- organizer earlier (manual) - start from a clean, not-checked-in state
-- for this specific idempotency check.
call test_helpers.authenticate_as(:'host_id'::uuid);
select public.undo_check_in(:'goer_org_rsvp_id'::uuid);

select is(
  (select already_checked_in from public.check_in_by_token(:'event_id'::uuid, :'org_token')),
  false,
  'the first scan of a valid token checks the attendee in'
);
select checked_in_at as first_scan_at from public.rsvps where id = :'goer_org_rsvp_id'::uuid \gset

select is(
  (select already_checked_in from public.check_in_by_token(:'event_id'::uuid, :'org_token')),
  true,
  'scanning the same token again reports already_checked_in'
);
select is(
  (select checked_in_at from public.rsvps where id = :'goer_org_rsvp_id'::uuid),
  :'first_scan_at'::timestamptz,
  'the second scan never overwrites the first check-in timestamp'
);
select is(
  (select count(*)::int from public.rsvps where id = :'goer_org_rsvp_id'::uuid),
  1,
  'scanning twice never creates a second row'
);
call test_helpers.clear_authentication();

-- Idempotent manual check-in, same shape.
call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select already_checked_in from public.check_in_rsvp(:'goer_admin_rsvp_id'::uuid)),
  true,
  'manually checking in an already-checked-in attendee reports already_checked_in'
);
call test_helpers.clear_authentication();

-- A QR from another event is refused, generically.
call test_helpers.authenticate_as(:'goer_other_event_id'::uuid);
select public.get_or_create_my_checkin_token(:'event_other_id'::uuid);
call test_helpers.clear_authentication();
select token as other_event_token from public.rsvp_checkin_tokens where rsvp_id = :'other_event_rsvp_id'::uuid \gset

call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format($sql$select public.check_in_by_token(%L, %L)$sql$, :'event_id'::uuid, :'other_event_token'),
  'código inválido',
  'a token minted for another event is refused with a generic error'
);

-- A tampered token is refused the same generic way.
select throws_ok(
  format($sql$select public.check_in_by_token(%L, %L)$sql$, :'event_id'::uuid, substr(:'shape_token', 1, length(:'shape_token') - 1) || (case when right(:'shape_token', 1) = 'a' then 'b' else 'a' end)),
  'código inválido',
  'a tampered token is refused with a generic error'
);

-- An unknown token (well-formed, never issued) is refused the same way.
select throws_ok(
  format($sql$select public.check_in_by_token(%L, %L)$sql$, :'event_id'::uuid, repeat('0', 48)),
  'código inválido',
  'an unknown token is refused with a generic error'
);
call test_helpers.clear_authentication();

-- A non-going RSVP's token (inserted directly, bypassing the mint
-- function, since get_or_create_my_checkin_token requires status = 'going')
-- is refused the same generic way - no oracle about why.
insert into public.rsvp_checkin_tokens (rsvp_id, token) values (:'maybe_rsvp_id'::uuid, repeat('1', 48));
call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format($sql$select public.check_in_by_token(%L, %L)$sql$, :'event_id'::uuid, repeat('1', 48)),
  'código inválido',
  'a token belonging to a non-going rsvp is refused with a generic error'
);

-- Manual check-in also refuses every non-going status, with a specific message.
select throws_ok(
  format($sql$select public.check_in_rsvp(%L)$sql$, :'waitlist_only_rsvp_id'::uuid),
  'esta persona no está en la lista de "voy"',
  'a waitlisted rsvp cannot be checked in'
);
select throws_ok(
  format($sql$select public.check_in_rsvp(%L)$sql$, :'maybe_rsvp_id'::uuid),
  'esta persona no está en la lista de "voy"',
  'a "maybe" rsvp cannot be checked in'
);
select throws_ok(
  format($sql$select public.check_in_rsvp(%L)$sql$, :'cancelled_rsvp_rsvp_id'::uuid),
  'esta persona no está en la lista de "voy"',
  'a cancelled rsvp cannot be checked in'
);

-- The window's two closed edges: not open yet, and already closed.
select throws_ok(
  format($sql$select public.check_in_rsvp(%L)$sql$, :'future_rsvp_id'::uuid),
  'el check-in abre 2 h antes del plan',
  'check-in is refused before the window opens'
);
select throws_ok(
  format($sql$select public.check_in_rsvp(%L)$sql$, :'past_rsvp_id'::uuid),
  'el check-in ya cerró',
  'check-in is refused once the window has closed'
);

-- A cancelled event refuses check-in outright, independent of timing.
select throws_ok(
  format($sql$select public.check_in_rsvp(%L)$sql$, :'cancelled_event_rsvp_id'::uuid),
  'este plan no está disponible para check-in',
  'a cancelled event refuses check-in'
);

-- Undo: the host undoes their own earlier check-in.
select is(
  (select checked_in_at from public.undo_check_in(:'goer_host_rsvp_id'::uuid)),
  null,
  'undo_check_in clears the check-in timestamp'
);
select is(
  (select checked_in_at from public.rsvps where id = :'goer_host_rsvp_id'::uuid),
  null,
  'the rsvp row itself is cleared after undo'
);
select is(
  (select check_in_method from public.rsvps where id = :'goer_host_rsvp_id'::uuid),
  null,
  'check_in_method is cleared after undo too (the consistency check stays satisfied)'
);
select throws_ok(
  format($sql$select public.undo_check_in(%L)$sql$, :'goer_host_rsvp_id'::uuid),
  'esta persona no tiene check-in',
  'undoing a check-in that was already undone fails clearly'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format($sql$select public.undo_check_in(%L)$sql$, :'goer_cohost_rsvp_id'::uuid),
  'no podés deshacer el check-in en este plan',
  'a plain member cannot undo someone else''s check-in'
);
call test_helpers.clear_authentication();

-- The manual guest list hides a blocked attendee from the host, the same
-- way get_event_attendees() does.
insert into public.blocks (blocker_id, blocked_id) values (:'host_id'::uuid, :'blocked_attendee_id'::uuid);

call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select count(*)::int from public.get_checkin_guest_list(:'event_id'::uuid) where user_id = :'blocked_attendee_id'::uuid),
  0,
  'the host''s guest list hides an attendee they blocked (or who blocked them)'
);
select ok(
  (select count(*)::int from public.get_checkin_guest_list(:'event_id'::uuid)) > 0,
  'the guest list still returns the other going attendees'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format($sql$select * from public.get_checkin_guest_list(%L)$sql$, :'event_id'::uuid),
  'no podés ver la lista de este plan',
  'a plain member cannot read the check-in guest list'
);
call test_helpers.clear_authentication();

-- The token table's lockdown: a member can read only their own token row,
-- and can never write to rsvps.checked_in_at or rsvp_checkin_tokens
-- directly - only the security definer functions above can.
call test_helpers.authenticate_as(:'goer_cohost_id'::uuid);
select is(
  (select count(*)::int from public.rsvp_checkin_tokens where rsvp_id = :'goer_host_rsvp_id'::uuid),
  0,
  'a member cannot read another member''s check-in token row'
);

-- goer_cohost_rsvp_id was legitimately checked in earlier (by the
-- co-host, step above); capture that real timestamp so the next
-- assertion proves the member's own direct UPDATE attempt changed
-- nothing, rather than comparing against null.
select checked_in_at as goer_cohost_original_checked_in_at from public.rsvps where id = :'goer_cohost_rsvp_id'::uuid \gset
update public.rsvps set checked_in_at = now() + interval '1 day', check_in_method = 'manual' where id = :'goer_cohost_rsvp_id'::uuid;
call test_helpers.clear_authentication();
select is(
  (select checked_in_at from public.rsvps where id = :'goer_cohost_rsvp_id'::uuid),
  :'goer_cohost_original_checked_in_at'::timestamptz,
  'a member updating their own checked_in_at directly has no effect (no update policy on rsvps)'
);

call test_helpers.authenticate_as(:'goer_cohost_id'::uuid);
select throws_ok(
  format($sql$insert into public.rsvp_checkin_tokens (rsvp_id, token) values (%L, %L)$sql$, :'goer_cohost_rsvp_id'::uuid, repeat('2', 48)),
  'new row violates row-level security policy for table "rsvp_checkin_tokens"',
  'a member cannot insert a check-in token row directly'
);

delete from public.rsvp_checkin_tokens where rsvp_id = :'goer_shape_rsvp_id'::uuid;
call test_helpers.clear_authentication();
select is(
  (select count(*)::int from public.rsvp_checkin_tokens where rsvp_id = :'goer_shape_rsvp_id'::uuid),
  1,
  'a member deleting another member''s token row directly has no effect'
);

select * from finish();
rollback;
