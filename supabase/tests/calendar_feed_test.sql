-- Ticket 010: the private per-member ICS feed's security-definer read path
-- (is_calendar_feed_token_valid / get_calendar_feed_events), the going-only
-- address/online_url masking, blocks hiding an event entirely, and RLS on
-- calendar_feed_tokens/notification_preferences. Unique fixture slug
-- ('faro-test-010c'), never 'faro' or 'faro-test'.
begin;
select plan(16);

select test_helpers.create_community('faro-test-010c') as faro_id \gset

select test_helpers.create_user('feedowner') as owner_id \gset
select test_helpers.create_user('feedother') as other_id \gset
select test_helpers.create_user('feedhostgoing') as host_going_id \gset
select test_helpers.create_user('feedhostmaybe') as host_maybe_id \gset
select test_helpers.create_user('feedhostblocked') as host_blocked_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'owner_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'host_going_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'host_maybe_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'host_blocked_id'::uuid, 'member');

-- A valid, non-revoked token for owner.
insert into public.calendar_feed_tokens (user_id, token_hash)
values (:'owner_id'::uuid, encode(digest('plain-token-owner', 'sha256'), 'hex'));

select ok(
  public.is_calendar_feed_token_valid(encode(digest('plain-token-owner', 'sha256'), 'hex')),
  'the correct hash of the plaintext token is valid'
);
select ok(
  not public.is_calendar_feed_token_valid(encode(digest('wrong-token', 'sha256'), 'hex')),
  'a different token''s hash is not valid'
);
select is(
  (select token_hash from public.calendar_feed_tokens where user_id = :'owner_id'::uuid),
  encode(digest('plain-token-owner', 'sha256'), 'hex'),
  'the stored value really is the sha-256 hash, not the plaintext'
);
select isnt(
  (select token_hash from public.calendar_feed_tokens where user_id = :'owner_id'::uuid),
  'plain-token-owner',
  'the plaintext token is never what is stored'
);

-- A "going" event (address + online link visible) and a "maybe" one (both masked).
insert into public.events (community_id, host_id, type, title, start_at, address, location_type, max_people, status)
values (:'faro_id'::uuid, :'host_going_id'::uuid, 'casual_meetup', 'plan al que voy', now() + interval '2 days', 'direccion visible', 'in_person', 10, 'published')
returning id as going_event_id \gset

insert into public.events (community_id, host_id, type, title, start_at, address, location_type, max_people, status)
values (:'faro_id'::uuid, :'host_maybe_id'::uuid, 'casual_meetup', 'plan que quizas', now() + interval '3 days', 'direccion oculta', 'in_person', 10, 'published')
returning id as maybe_event_id \gset

-- A plan hosted by someone owner is about to block - should disappear from the feed entirely.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_blocked_id'::uuid, 'casual_meetup', 'plan de alguien bloqueado', now() + interval '4 days', 10, 'published')
returning id as blocked_event_id \gset

insert into public.rsvps (event_id, user_id, status) values
  (:'going_event_id'::uuid, :'owner_id'::uuid, 'going'),
  (:'maybe_event_id'::uuid, :'owner_id'::uuid, 'maybe'),
  (:'blocked_event_id'::uuid, :'owner_id'::uuid, 'going');

select is(
  (select count(*)::int from public.get_calendar_feed_events(encode(digest('plain-token-owner', 'sha256'), 'hex'))),
  3,
  'the feed has all three RSVPd events before any block or revoke'
);

select is(
  (select address from public.get_calendar_feed_events(encode(digest('plain-token-owner', 'sha256'), 'hex')) where event_id = :'going_event_id'::uuid),
  'direccion visible',
  'a "going" RSVP shows the real address'
);
select is(
  (select address from public.get_calendar_feed_events(encode(digest('plain-token-owner', 'sha256'), 'hex')) where event_id = :'maybe_event_id'::uuid),
  null,
  'a "maybe" RSVP never shows the address - same going-only rule as everywhere else'
);

-- Blocking the third event's host removes it from the feed entirely, not just masks it.
insert into public.blocks (blocker_id, blocked_id) values (:'owner_id'::uuid, :'host_blocked_id'::uuid);

select is(
  (select count(*)::int from public.get_calendar_feed_events(encode(digest('plain-token-owner', 'sha256'), 'hex')) where event_id = :'blocked_event_id'::uuid),
  0,
  'blocking a host removes their event from the feed entirely'
);
select is(
  (select count(*)::int from public.get_calendar_feed_events(encode(digest('plain-token-owner', 'sha256'), 'hex'))),
  2,
  'the feed now only has the two un-blocked events'
);

-- Revoking stops the feed immediately - no rotation needed.
update public.calendar_feed_tokens set revoked_at = now() where user_id = :'owner_id'::uuid;

select ok(
  not public.is_calendar_feed_token_valid(encode(digest('plain-token-owner', 'sha256'), 'hex')),
  'a revoked token is no longer valid'
);
select is(
  (select count(*)::int from public.get_calendar_feed_events(encode(digest('plain-token-owner', 'sha256'), 'hex'))),
  0,
  'get_calendar_feed_events also stops returning rows for a revoked token, independently of the valid-check'
);

-- calendar_feed_tokens RLS: own row only.
call test_helpers.authenticate_as(:'owner_id'::uuid);
select is(
  (select count(*)::int from public.calendar_feed_tokens where user_id = :'owner_id'::uuid),
  1,
  'the owner can read their own calendar_feed_tokens row'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'other_id'::uuid);
select is(
  (select count(*)::int from public.calendar_feed_tokens where user_id = :'owner_id'::uuid),
  0,
  'another member cannot read someone else''s calendar_feed_tokens row'
);
call test_helpers.clear_authentication();

-- notification_preferences RLS: own row only, insert/update/select.
call test_helpers.authenticate_as(:'owner_id'::uuid);
select lives_ok(
  format($sql$insert into public.notification_preferences (user_id, type, email_enabled) values (%L, 'reminder', false)$sql$, :'owner_id'::uuid),
  'a member can set their own notification preference'
);
select throws_ok(
  format($sql$insert into public.notification_preferences (user_id, type, email_enabled) values (%L, 'reminder', false)$sql$, :'other_id'::uuid),
  'new row violates row-level security policy for table "notification_preferences"',
  'a member cannot set a preference on someone else''s behalf'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'other_id'::uuid);
select is(
  (select count(*)::int from public.notification_preferences where user_id = :'owner_id'::uuid),
  0,
  'another member cannot read someone else''s notification preferences'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
