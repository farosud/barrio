-- Ticket 008: set_rsvp() - verification/membership/published-only gates and
-- capacity sending new "going" requests to the waitlist. Ticket P0G-14
-- changed what happens when a "going" spot frees up: instead of promoting
-- the earliest waitlisted member outright, it opens that person's 6h claim
-- offer (see supabase/tests/waitlist_claims_test.sql for the full offer/
-- claim/expiry state machine) - claiming it is what actually promotes them.
-- Uses a unique community slug ('faro-test-008'), never 'faro' or 'faro-test'.
begin;
select plan(22);

select test_helpers.create_community('faro-test-008') as faro_id \gset

select test_helpers.create_user('rsvpmember008') as member_id \gset
select test_helpers.create_user('rsvpunverified008') as unverified_id \gset
select test_helpers.create_user('rsvpoutsider008') as outsider_id \gset
select test_helpers.create_user('rsvpone008') as member1_id \gset
select test_helpers.create_user('rsvptwo008') as member2_id \gset
select test_helpers.create_user('rsvpthree008') as member3_id \gset
select test_helpers.create_user('rsvpfour008') as member4_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'unverified_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'member1_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'member2_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'member3_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'member4_id'::uuid, 'member');

update public.users set email_verified_at = now()
  where id in (:'member_id'::uuid, :'member1_id'::uuid, :'member2_id'::uuid, :'member3_id'::uuid, :'member4_id'::uuid);
-- rsvpunverified008 and rsvpoutsider008 (not a member) are left out on purpose.

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'member_id'::uuid, 'casual_meetup', 'asado con cupo chico', now() + interval '2 days', 2, 'published')
returning id as event_id \gset

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'member_id'::uuid, 'workshop', 'taller sin aprobar', now() + interval '2 days', 10, 'pending_approval')
returning id as pending_event_id \gset

-- A non-member cannot RSVP at all.
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format($sql$select public.set_rsvp(%L, 'going')$sql$, :'event_id'::uuid),
  'only a member of the community can RSVP to this event',
  'a non-member cannot RSVP'
);
call test_helpers.clear_authentication();

-- An unverified member cannot RSVP either.
call test_helpers.authenticate_as(:'unverified_id'::uuid);
select throws_ok(
  format($sql$select public.set_rsvp(%L, 'going')$sql$, :'event_id'::uuid),
  'only a verified member can RSVP',
  'an unverified member cannot RSVP'
);
call test_helpers.clear_authentication();

-- Nobody can RSVP to an event that isn't published yet.
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format($sql$select public.set_rsvp(%L, 'going')$sql$, :'pending_event_id'::uuid),
  'this event is not open for RSVPs',
  'RSVPing to a pending-approval event is rejected'
);

-- "waitlist" cannot be requested directly.
select throws_ok(
  format($sql$select public.set_rsvp(%L, 'waitlist')$sql$, :'event_id'::uuid),
  'waitlist is assigned automatically when an event is full, not requested directly',
  'a member cannot request waitlist directly'
);
call test_helpers.clear_authentication();

-- member1 and member2 fill the event's 2 spots.
call test_helpers.authenticate_as(:'member1_id'::uuid);
select is((public.set_rsvp(:'event_id'::uuid, 'going')).status::text, 'going', 'member1 is going');
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'member2_id'::uuid);
select is((public.set_rsvp(:'event_id'::uuid, 'going')).status::text, 'going', 'member2 is going');
call test_helpers.clear_authentication();

-- member3 requesting "going" on a full event is redirected to the waitlist.
call test_helpers.authenticate_as(:'member3_id'::uuid);
select is((public.set_rsvp(:'event_id'::uuid, 'going')).status::text, 'waitlist', 'member3 is sent to the waitlist when the event is full');
call test_helpers.clear_authentication();

-- member4 requesting "going" goes to the waitlist too, after member3.
call test_helpers.authenticate_as(:'member4_id'::uuid);
select is((public.set_rsvp(:'event_id'::uuid, 'going')).status::text, 'waitlist', 'member4 also goes to the waitlist');
call test_helpers.clear_authentication();

select is(
  (select waitlist_position from public.rsvps where event_id = :'event_id'::uuid and user_id = :'member3_id'::uuid),
  1,
  'member3 is first on the waitlist'
);

select is(
  (select waitlist_position from public.rsvps where event_id = :'event_id'::uuid and user_id = :'member4_id'::uuid),
  2,
  'member4 is second on the waitlist'
);

-- Idempotent: member2 RSVPing "going" again changes nothing and promotes nobody.
call test_helpers.authenticate_as(:'member2_id'::uuid);
select is((public.set_rsvp(:'event_id'::uuid, 'going')).status::text, 'going', 'RSVPing the same status again is a harmless no-op');
call test_helpers.clear_authentication();

select is(
  (select status::text from public.rsvps where event_id = :'event_id'::uuid and user_id = :'member3_id'::uuid),
  'waitlist',
  'nobody got promoted just from a no-op RSVP'
);

-- member1 cancels - frees a "going" spot. P0G-14: this no longer promotes
-- member3 (first on the waitlist) outright - it opens a 6h claim offer for
-- them instead.
call test_helpers.authenticate_as(:'member1_id'::uuid);
select is((public.set_rsvp(:'event_id'::uuid, 'not_going')).status::text, 'not_going', 'member1 cancels');
call test_helpers.clear_authentication();

select is(
  (select status::text from public.rsvps where event_id = :'event_id'::uuid and user_id = :'member3_id'::uuid),
  'waitlist',
  'member3 (first on the waitlist) stays "waitlist" - not promoted outright'
);

select is(
  (select count(*)::int from public.waitlist_offers o
     join public.rsvps r on r.id = o.rsvp_id
     where r.event_id = :'event_id'::uuid and r.user_id = :'member3_id'::uuid and o.status = 'pending'),
  1,
  'member3 got a pending claim offer instead'
);

select is(
  (select status::text from public.rsvps where event_id = :'event_id'::uuid and user_id = :'member4_id'::uuid),
  'waitlist',
  'member4 (second on the waitlist) has no offer yet - only one spot freed'
);

-- Claiming the offer is what actually promotes member3.
call test_helpers.authenticate_as(:'member3_id'::uuid);
select is(
  (public.claim_waitlist_offer(
    (select o.id from public.waitlist_offers o
       join public.rsvps r on r.id = o.rsvp_id
       where r.event_id = :'event_id'::uuid and r.user_id = :'member3_id'::uuid and o.status = 'pending')
  )).status::text,
  'going',
  'member3 claims the offer and becomes going'
);
call test_helpers.clear_authentication();

select is(
  (select waitlist_position from public.rsvps where event_id = :'event_id'::uuid and user_id = :'member3_id'::uuid),
  null,
  'the claimed member no longer has a waitlist position'
);

select is(
  (select status::text from public.rsvps where event_id = :'event_id'::uuid and user_id = :'member4_id'::uuid),
  'waitlist',
  'member4 (second on the waitlist) is still not promoted - only one spot freed'
);

-- A regular "voy" press from a still-waitlisted member (member4) is a
-- no-op - promotion only ever happens by claiming an offer.
call test_helpers.authenticate_as(:'member4_id'::uuid);
select is((public.set_rsvp(:'event_id'::uuid, 'going')).status::text, 'waitlist', 'member4 pressing "voy" again while waitlisted changes nothing');
call test_helpers.clear_authentication();

select is(
  (select waitlist_position from public.rsvps where event_id = :'event_id'::uuid and user_id = :'member4_id'::uuid),
  2,
  'member4 keeps the same waitlist position after that no-op'
);

-- Switching from "maybe" to "not_going" without ever having been "going" promotes nobody.
call test_helpers.authenticate_as(:'member_id'::uuid);
select public.set_rsvp(:'event_id'::uuid, 'maybe');
select public.set_rsvp(:'event_id'::uuid, 'not_going');
call test_helpers.clear_authentication();

select is(
  (select status::text from public.rsvps where event_id = :'event_id'::uuid and user_id = :'member4_id'::uuid),
  'waitlist',
  'leaving from maybe/not_going (never having been going) does not free a spot'
);

select * from finish();
rollback;
