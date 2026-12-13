-- Ticket 024: web push.
--
-- Covers: row level security on push_subscriptions (a member reads,
-- inserts and deletes only their own rows; nobody else - not an organizer,
-- not an admin - can read an endpoint or its keys; no direct update),
-- save_push_subscription() (refresh, and a shared device moving to the
-- member who opted in last), the job's functions being service role only,
-- what get_pending_push_deliveries() returns (unread, last day, has a
-- device, not expired, in-app and push switches, the inbox's scout rule,
-- announcements hidden by a block or a changed RSVP, event details only
-- when the member can read the event), and the ledger: a claim is given
-- once, a sent push is never claimed again, a retry is, up to three
-- attempts, and a gone subscription is deleted. Fixture slug
-- 'faro-test-024' - never 'faro' (seeded) or 'faro-test'. Every endpoint
-- is on the reserved .invalid domain; nothing here sends anything.
begin;
select plan(66);

select test_helpers.create_community('faro-test-024') as faro_id \gset

select test_helpers.create_user('pushowner024') as owner_id \gset
select test_helpers.create_user('pushother024') as other_id \gset
select test_helpers.create_user('pushorganizer024') as organizer_id \gset
select test_helpers.create_user('pushadmin024') as admin_id \gset
select test_helpers.create_user('pushhost024') as host_id \gset
select test_helpers.create_user('pushblocker024') as blocker_id \gset
select test_helpers.create_user('pushleaver024') as leaver_id \gset
select test_helpers.create_user('pushnosub024') as nosub_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'owner_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'other_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'blocker_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'leaver_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'nosub_id'::uuid, 'member');

-- ---------------------------------------------------------------------
-- 1. push_subscriptions: row level security.
-- ---------------------------------------------------------------------

call test_helpers.authenticate_as(:'owner_id'::uuid);

-- 1
select lives_ok(
  format($sql$insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
    values (%L, 'https://push.invalid/024-owner', 'owner-p256dh', 'owner-auth', 'navegador de prueba')$sql$, :'owner_id'::uuid),
  'a member can store a subscription for themself'
);

-- 2
select throws_ok(
  format($sql$insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
    values (%L, 'https://push.invalid/024-forged', 'x', 'y')$sql$, :'other_id'::uuid),
  'new row violates row-level security policy for table "push_subscriptions"',
  'a member cannot store a subscription for someone else'
);

call test_helpers.clear_authentication();

select id as owner_sub_id from public.push_subscriptions where endpoint = 'https://push.invalid/024-owner' \gset

insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values (:'other_id'::uuid, 'https://push.invalid/024-other', 'other-p256dh', 'other-auth')
returning id as other_sub_id \gset

call test_helpers.authenticate_as(:'owner_id'::uuid);

-- 3
select is(
  (select count(*)::int from public.push_subscriptions),
  1,
  'a member reads exactly their own subscriptions'
);

-- 4
select is(
  (select count(*)::int from public.push_subscriptions where user_id = :'other_id'::uuid),
  0,
  'a member cannot read someone else''s subscription'
);

-- 5
select is(
  (select count(*)::int from public.push_subscriptions
    where endpoint = 'https://push.invalid/024-other' or p256dh = 'other-p256dh' or auth = 'other-auth'),
  0,
  'someone else''s endpoint and keys cannot be found by value either'
);

-- 6
select lives_ok(
  format($sql$update public.push_subscriptions set endpoint = 'https://push.invalid/024-moved', user_id = %L$sql$, :'other_id'::uuid),
  'a direct update matches no row (there is no update policy)'
);

-- 7
select lives_ok(
  format($sql$delete from public.push_subscriptions where id = %L$sql$, :'other_sub_id'::uuid),
  'deleting someone else''s subscription matches no row'
);

call test_helpers.clear_authentication();

-- 8
select is(
  (select endpoint || '|' || user_id from public.push_subscriptions where id = :'owner_sub_id'::uuid),
  'https://push.invalid/024-owner|' || :'owner_id',
  'the direct update changed nothing'
);

-- 9
select is(
  (select count(*)::int from public.push_subscriptions where id = :'other_sub_id'::uuid),
  1,
  'the other member''s subscription is still there'
);

call test_helpers.authenticate_as(:'organizer_id'::uuid);

-- 10
select is(
  (select count(*)::int from public.push_subscriptions),
  0,
  'an organizer of the same community reads no subscription'
);

call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'admin_id'::uuid);

-- 11
select is(
  (select count(*)::int from public.push_subscriptions),
  0,
  'an admin of the same community reads no subscription'
);

call test_helpers.clear_authentication();

set local role anon;

-- 12
select is(
  (select count(*)::int from public.push_subscriptions),
  0,
  'nobody reads a subscription without a session'
);

reset role;

-- 13
select throws_ok(
  format($sql$insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
    values (%L, 'http://push.invalid/024-plain', 'x', 'y')$sql$, :'owner_id'::uuid),
  'new row for relation "push_subscriptions" violates check constraint "push_subscriptions_endpoint_https"',
  'an endpoint that is not https is rejected'
);

-- 14
select throws_ok(
  format($sql$insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
    values (%L, 'https://push.invalid/024-owner', 'x', 'y')$sql$, :'other_id'::uuid),
  'duplicate key value violates unique constraint "push_subscriptions_endpoint_key"',
  'an endpoint is stored once'
);

-- ---------------------------------------------------------------------
-- 2. save_push_subscription().
-- ---------------------------------------------------------------------

-- A device the owner opted in on, later used by the other member.
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values (:'owner_id'::uuid, 'https://push.invalid/024-shared', 'shared-old-p256dh', 'shared-old-auth')
returning id as shared_sub_id \gset

call test_helpers.authenticate_as(:'owner_id'::uuid);

-- 15
select is(
  public.save_push_subscription('https://push.invalid/024-owner', 'owner-p256dh-2', 'owner-auth-2', 'navegador de prueba'),
  :'owner_sub_id'::uuid,
  'saving the same endpoint again keeps the same row'
);

-- 16
select is(
  (select p256dh || '|' || auth from public.push_subscriptions where id = :'owner_sub_id'::uuid),
  'owner-p256dh-2|owner-auth-2',
  'and refreshes its keys'
);

call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'other_id'::uuid);

-- 17
select is(
  public.save_push_subscription('https://push.invalid/024-shared', 'shared-new-p256dh', 'shared-new-auth', null),
  :'shared_sub_id'::uuid,
  'opting in on a device someone else used before reuses that endpoint''s row'
);

call test_helpers.clear_authentication();

-- 18
select is(
  (select user_id || '|' || p256dh from public.push_subscriptions where endpoint = 'https://push.invalid/024-shared'),
  :'other_id' || '|shared-new-p256dh',
  'the shared device now belongs to the member who opted in last, with their keys'
);

-- 19
select throws_ok(
  $sql$select public.save_push_subscription('https://push.invalid/024-nobody', 'x', 'y', null)$sql$,
  'save_push_subscription requires an authenticated caller',
  'save_push_subscription() needs a signed-in member'
);

-- 20
select ok(
  not has_function_privilege('anon', 'public.save_push_subscription(text, text, text, text)', 'execute')
    and has_function_privilege('authenticated', 'public.save_push_subscription(text, text, text, text)', 'execute'),
  'save_push_subscription() is for signed-in members only'
);

-- Opting out: a member deletes their own row.
call test_helpers.authenticate_as(:'other_id'::uuid);

-- 21
select lives_ok(
  $sql$delete from public.push_subscriptions where endpoint = 'https://push.invalid/024-shared'$sql$,
  'a member can delete their own subscription'
);

call test_helpers.clear_authentication();

-- 22
select is(
  (select count(*)::int from public.push_subscriptions where endpoint = 'https://push.invalid/024-shared'),
  0,
  'opting out removes the stored subscription'
);

-- ---------------------------------------------------------------------
-- 3. The job's functions and the ledger are service role only.
-- ---------------------------------------------------------------------

-- 23
select ok(
  not has_function_privilege('anon', 'public.get_pending_push_deliveries(integer, timestamptz)', 'execute')
    and not has_function_privilege('authenticated', 'public.get_pending_push_deliveries(integer, timestamptz)', 'execute')
    and has_function_privilege('service_role', 'public.get_pending_push_deliveries(integer, timestamptz)', 'execute'),
  'get_pending_push_deliveries() is service role only'
);

-- 24
select ok(
  not has_function_privilege('anon', 'public.claim_push_delivery(uuid, uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.claim_push_delivery(uuid, uuid)', 'execute')
    and has_function_privilege('service_role', 'public.claim_push_delivery(uuid, uuid)', 'execute')
    and not has_function_privilege('anon', 'public.complete_push_delivery(uuid, uuid, text)', 'execute')
    and not has_function_privilege('authenticated', 'public.complete_push_delivery(uuid, uuid, text)', 'execute')
    and has_function_privilege('service_role', 'public.complete_push_delivery(uuid, uuid, text)', 'execute'),
  'claim_push_delivery() and complete_push_delivery() are service role only'
);

-- 25
select ok(
  not has_function_privilege('anon', 'public.push_can_read_event(uuid, uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.push_can_read_event(uuid, uuid)', 'execute'),
  'push_can_read_event() cannot be used by a member to probe what someone else can see'
);

call test_helpers.authenticate_as(:'owner_id'::uuid);

-- 26
select throws_ok(
  'select count(*) from public.get_pending_push_deliveries()',
  'permission denied for function get_pending_push_deliveries',
  'a member cannot list pending pushes (they carry everyone''s endpoints)'
);

-- 27
select throws_ok(
  'select count(*) from public.notification_push_deliveries',
  'permission denied for table notification_push_deliveries',
  'a member cannot read the delivery ledger'
);

call test_helpers.clear_authentication();

-- ---------------------------------------------------------------------
-- 4. get_pending_push_deliveries(): what is pending.
-- ---------------------------------------------------------------------

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan 024', now() + interval '3 days', 20, 'published')
returning id as event_id \gset

insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'owner_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'other_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'blocker_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'leaver_id'::uuid, 'not_going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'nosub_id'::uuid, 'going');

-- Fixture notices, inserted directly (as the superuser the test connects
-- as) with explicit created_at values: now() is constant inside this one
-- transaction.
insert into public.notifications (user_id, type, payload, created_at)
values (:'owner_id'::uuid, 'event_changed', jsonb_build_object('event_id', :'event_id'::uuid, 'title', 'plan 024'), now() - interval '3 hours')
returning id as n_changed_id \gset

insert into public.notifications (user_id, type, payload, created_at)
values (:'owner_id'::uuid, 'reminder_24h', jsonb_build_object('event_id', :'event_id'::uuid), now() - interval '2 hours')
returning id as n_reminder_id \gset

-- Too old to push.
insert into public.notifications (user_id, type, payload, created_at)
values (:'owner_id'::uuid, 'rsvp_confirmation', jsonb_build_object('event_id', :'event_id'::uuid), now() - interval '2 days')
returning id as n_old_id \gset

-- Already read in the app.
insert into public.notifications (user_id, type, payload, read_at, created_at)
values (:'owner_id'::uuid, 'feedback_request', jsonb_build_object('event_id', :'event_id'::uuid), now(), now() - interval '1 hour')
returning id as n_read_id \gset

insert into public.notifications (user_id, type, payload, created_at)
values (:'other_id'::uuid, 'rsvp_confirmation', jsonb_build_object('event_id', :'event_id'::uuid), now() - interval '1 hour')
returning id as o_notice_id \gset

-- A member who never opted in on any device.
insert into public.notifications (user_id, type, payload, created_at)
values (:'nosub_id'::uuid, 'rsvp_confirmation', jsonb_build_object('event_id', :'event_id'::uuid), now() - interval '1 hour');

-- 28
select is(
  (select string_agg(p.type, ',' order by p.type) from public.get_pending_push_deliveries() p where p.user_id = :'owner_id'::uuid),
  'event_changed,reminder_24h',
  'only unread notices from the last day are pending'
);

-- 29
select is(
  (select count(*)::int from public.get_pending_push_deliveries()),
  3,
  'one pending row per notice and device, across members'
);

-- 30
select is(
  (select count(*)::int from public.get_pending_push_deliveries() p where p.user_id = :'nosub_id'::uuid),
  0,
  'a member without a subscription gets no push'
);

-- 31
select is(
  (select p.endpoint || '|' || p.p256dh || '|' || p.auth from public.get_pending_push_deliveries() p where p.notification_id = :'o_notice_id'::uuid),
  'https://push.invalid/024-other|other-p256dh|other-auth',
  'a notice is paired with its own member''s device'
);

-- 32
select is(
  (select p.event_title || '|' || p.event_status || '|' || p.community_slug
     from public.get_pending_push_deliveries() p where p.notification_id = :'n_changed_id'::uuid),
  'plan 024|published|faro-test-024',
  'a plan the member can read comes with its title, status and community slug'
);

-- 33
select is(
  (select count(*)::int from public.get_pending_push_deliveries(1)),
  1,
  'the limit is respected'
);

-- 34
select is(
  (select p.type from public.get_pending_push_deliveries(1) p),
  'event_changed',
  'oldest notice first'
);

-- A second device for the owner.
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values (:'owner_id'::uuid, 'https://push.invalid/024-owner-laptop', 'laptop-p256dh', 'laptop-auth')
returning id as laptop_sub_id \gset

-- 35
select is(
  (select count(*)::int from public.get_pending_push_deliveries() p where p.user_id = :'owner_id'::uuid),
  4,
  'every device of the member gets each notice'
);

update public.push_subscriptions set expires_at = now() - interval '1 minute' where id = :'laptop_sub_id'::uuid;

-- 36
select is(
  (select count(*)::int from public.get_pending_push_deliveries() p where p.subscription_id = :'laptop_sub_id'::uuid),
  0,
  'an expired subscription gets nothing'
);

delete from public.push_subscriptions where id = :'laptop_sub_id'::uuid;

-- A notice from before the injected clock's window.
-- 37
select is(
  (select count(*)::int from public.get_pending_push_deliveries(200, now() + interval '23 hours') p where p.user_id = :'owner_id'::uuid),
  0,
  'p_now moves the one-day window'
);

-- The per-type switches. 'reminder' covers reminder_24h.
call test_helpers.authenticate_as(:'owner_id'::uuid);

-- 38
select lives_ok(
  format($sql$insert into public.notification_preferences (user_id, type, push_enabled) values (%L, 'reminder', false)$sql$, :'owner_id'::uuid),
  'a member can switch push off for one kind'
);

call test_helpers.clear_authentication();

-- 39
select is(
  (select string_agg(p.type, ',' order by p.type) from public.get_pending_push_deliveries() p where p.user_id = :'owner_id'::uuid),
  'event_changed',
  'a kind with push switched off is not pending'
);

-- 40
select is(
  (select email_enabled::text || '|' || in_app_enabled::text from public.notification_preferences
    where user_id = :'owner_id'::uuid and type = 'reminder'),
  'true|true',
  'the push switch did not move the email or the in-app switch'
);

update public.notification_preferences set push_enabled = true, in_app_enabled = false
  where user_id = :'owner_id'::uuid and type = 'reminder';

-- 41
select is(
  (select string_agg(p.type, ',' order by p.type) from public.get_pending_push_deliveries() p where p.user_id = :'owner_id'::uuid),
  'event_changed',
  'a kind hidden from the inbox is not pushed either'
);

update public.notification_preferences set in_app_enabled = true
  where user_id = :'owner_id'::uuid and type = 'reminder';

-- 42
select is(
  (select string_agg(p.type, ',' order by p.type) from public.get_pending_push_deliveries() p where p.user_id = :'owner_id'::uuid),
  'event_changed,reminder_24h',
  'switching the kind back on makes it pending again'
);

-- Announcements (ticket 025): pushed only while the member can read the text.
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values (:'blocker_id'::uuid, 'https://push.invalid/024-blocker', 'blocker-p256dh', 'blocker-auth')
returning id as blocker_sub_id \gset

insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values (:'leaver_id'::uuid, 'https://push.invalid/024-leaver', 'leaver-p256dh', 'leaver-auth');

insert into public.event_announcements (event_id, author_id, body)
values (:'event_id'::uuid, :'host_id'::uuid, 'cambiamos el punto de encuentro 024')
returning id as announcement_id \gset

insert into public.notifications (user_id, type, payload, created_at)
values (
  :'owner_id'::uuid, 'announcement',
  jsonb_build_object('event_id', :'event_id'::uuid, 'title', 'plan 024', 'community_slug', 'faro-test-024', 'announcement_id', :'announcement_id'::uuid),
  now() - interval '30 minutes'
)
returning id as n_announcement_id \gset

insert into public.notifications (user_id, type, payload, created_at)
values (
  :'blocker_id'::uuid, 'announcement',
  jsonb_build_object('event_id', :'event_id'::uuid, 'title', 'plan 024', 'community_slug', 'faro-test-024', 'announcement_id', :'announcement_id'::uuid),
  now() - interval '30 minutes'
);

insert into public.notifications (user_id, type, payload, created_at)
values (
  :'leaver_id'::uuid, 'announcement',
  jsonb_build_object('event_id', :'event_id'::uuid, 'title', 'plan 024', 'community_slug', 'faro-test-024', 'announcement_id', :'announcement_id'::uuid),
  now() - interval '30 minutes'
);

-- The blocker got their notice while going, then blocked the host.
insert into public.blocks (blocker_id, blocked_id) values (:'blocker_id'::uuid, :'host_id'::uuid);

insert into public.notifications (user_id, type, payload, created_at)
values (:'blocker_id'::uuid, 'event_changed', jsonb_build_object('event_id', :'event_id'::uuid, 'title', 'plan 024'), now() - interval '20 minutes')
returning id as blocker_changed_id \gset

-- 43
select is(
  (select count(*)::int from public.get_pending_push_deliveries() p where p.notification_id = :'n_announcement_id'::uuid),
  1,
  'an announcement the member can read is pending'
);

-- 44
select is(
  (select count(*)::int from public.get_pending_push_deliveries() p where p.user_id = :'blocker_id'::uuid and p.type = 'announcement'),
  0,
  'an announcement is not pushed to someone with a block with the host'
);

-- 45
select is(
  (select count(*)::int from public.get_pending_push_deliveries() p where p.user_id = :'leaver_id'::uuid),
  0,
  'an announcement is not pushed to someone who is no longer going or maybe'
);

-- 46
select ok(
  (select p.event_id is null and p.event_title is null and p.community_slug is null
     from public.get_pending_push_deliveries() p where p.notification_id = :'blocker_changed_id'::uuid),
  'a notice about a plan the member can no longer read is pending without the plan''s details'
);

-- A payload that does not hold a uuid must not break the job.
insert into public.notifications (user_id, type, payload, created_at)
values (:'owner_id'::uuid, 'announcement', jsonb_build_object('event_id', 'no-es-un-uuid', 'announcement_id', 'tampoco'), now() - interval '10 minutes')
returning id as n_broken_id \gset

-- 47
select is(
  (select count(*)::int from public.get_pending_push_deliveries() p where p.notification_id = :'n_broken_id'::uuid),
  0,
  'an announcement notice with no readable announcement is skipped, without an error'
);

-- Scout invites: the inbox's own rule (only while the invite is visible).
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, audience)
values (:'faro_id'::uuid, :'host_id'::uuid, 'dinner', 'cena scout 024', now() + interval '5 days', 8, 'published', 'scout')
returning id as scout_event_id \gset

insert into public.event_invites (event_id, user_id, status) values (:'scout_event_id'::uuid, :'owner_id'::uuid, 'pending');

insert into public.notifications (user_id, type, payload, created_at)
values (:'owner_id'::uuid, 'scout_invite', jsonb_build_object('event_id', :'scout_event_id'::uuid, 'title', 'cena scout 024'), now() - interval '5 minutes')
returning id as n_scout_id \gset

-- 48
select is(
  (select count(*)::int from public.get_pending_push_deliveries() p where p.notification_id = :'n_scout_id'::uuid),
  0,
  'a scout notice is not pushed while its invite is still pending'
);

update public.event_invites set status = 'visible' where event_id = :'scout_event_id'::uuid and user_id = :'owner_id'::uuid;

-- 49
select is(
  (select p.event_title from public.get_pending_push_deliveries() p where p.notification_id = :'n_scout_id'::uuid),
  'cena scout 024',
  'a scout notice is pushed once its invite is visible, and the invitee can read the plan'
);

update public.event_invites set status = 'revoked' where event_id = :'scout_event_id'::uuid and user_id = :'owner_id'::uuid;

-- 50
select is(
  (select count(*)::int from public.get_pending_push_deliveries() p where p.notification_id = :'n_scout_id'::uuid),
  0,
  'a scout notice is not pushed once its invite is revoked'
);

-- ---------------------------------------------------------------------
-- 5. The ledger: at most one push per notice per device.
-- ---------------------------------------------------------------------

-- 51
select is(
  public.claim_push_delivery(:'n_changed_id'::uuid, :'owner_sub_id'::uuid),
  true,
  'the first claim of a notice for a device succeeds'
);

-- 52
select is(
  public.claim_push_delivery(:'n_changed_id'::uuid, :'owner_sub_id'::uuid),
  false,
  'a second claim of the same pair gets nothing'
);

-- 53
select is(
  (select count(*)::int || '|' || min(status) || '|' || min(attempts)
     from public.notification_push_deliveries
    where notification_id = :'n_changed_id'::uuid and subscription_id = :'owner_sub_id'::uuid),
  '1|claimed|1',
  'there is exactly one ledger row for the pair'
);

-- 54
select is(
  (select count(*)::int from public.get_pending_push_deliveries() p where p.notification_id = :'n_changed_id'::uuid),
  0,
  'a claimed notice is no longer pending'
);

-- 55
select is(
  public.claim_push_delivery(:'o_notice_id'::uuid, :'owner_sub_id'::uuid),
  false,
  'a notice cannot be claimed for another member''s device'
);

-- 56
select is(
  (select count(*)::int from public.notification_push_deliveries where notification_id = :'o_notice_id'::uuid),
  0,
  'and that attempt leaves no ledger row'
);

select public.complete_push_delivery(:'n_changed_id'::uuid, :'owner_sub_id'::uuid, 'sent');

-- 57
select ok(
  (select status = 'sent' and sent_at is not null from public.notification_push_deliveries
    where notification_id = :'n_changed_id'::uuid and subscription_id = :'owner_sub_id'::uuid)
    and (select last_used_at is not null from public.push_subscriptions where id = :'owner_sub_id'::uuid),
  'a delivered push is marked sent and stamps the device''s last_used_at'
);

-- 58
select is(
  public.claim_push_delivery(:'n_changed_id'::uuid, :'owner_sub_id'::uuid),
  false,
  'a sent push is never claimed again'
);

-- 429 / 5xx: left for a later run, up to three attempts.
select public.claim_push_delivery(:'n_reminder_id'::uuid, :'owner_sub_id'::uuid);
select public.complete_push_delivery(:'n_reminder_id'::uuid, :'owner_sub_id'::uuid, 'retry');

-- 59
select is(
  (select count(*)::int from public.get_pending_push_deliveries() p where p.notification_id = :'n_reminder_id'::uuid),
  1,
  'a push left for a later run is pending again'
);

-- 60
select is(
  public.claim_push_delivery(:'n_reminder_id'::uuid, :'owner_sub_id'::uuid),
  true,
  'and can be claimed again'
);

-- 61
select is(
  public.claim_push_delivery(:'n_reminder_id'::uuid, :'owner_sub_id'::uuid),
  false,
  'but only by one run at a time'
);

select public.complete_push_delivery(:'n_reminder_id'::uuid, :'owner_sub_id'::uuid, 'retry');
select public.claim_push_delivery(:'n_reminder_id'::uuid, :'owner_sub_id'::uuid);
select public.complete_push_delivery(:'n_reminder_id'::uuid, :'owner_sub_id'::uuid, 'retry');

-- 62
select is(
  (select status || '|' || attempts from public.notification_push_deliveries
    where notification_id = :'n_reminder_id'::uuid and subscription_id = :'owner_sub_id'::uuid),
  'failed|3',
  'the third failed attempt is the last: the push is marked failed'
);

-- 63
select is(
  public.claim_push_delivery(:'n_reminder_id'::uuid, :'owner_sub_id'::uuid)::text
    || '|' || (select count(*)::int from public.get_pending_push_deliveries() p where p.notification_id = :'n_reminder_id'::uuid),
  'false|0',
  'a failed push is neither pending nor claimable'
);

-- 64
select throws_ok(
  format($sql$select public.complete_push_delivery(%L, %L, 'inventado')$sql$, :'n_announcement_id'::uuid, :'owner_sub_id'::uuid),
  'unknown push outcome "inventado"',
  'an unknown outcome is rejected'
);

-- 404 / 410: the subscription is gone.
select public.complete_push_delivery(:'blocker_changed_id'::uuid, :'blocker_sub_id'::uuid, 'gone');

-- 65
select is(
  (select count(*)::int from public.push_subscriptions where id = :'blocker_sub_id'::uuid),
  1,
  'reporting a pair gone without having claimed it deletes nothing'
);

select public.claim_push_delivery(:'n_announcement_id'::uuid, :'owner_sub_id'::uuid);
select public.complete_push_delivery(:'n_announcement_id'::uuid, :'owner_sub_id'::uuid, 'gone');

-- 66
select is(
  (select count(*)::int from public.push_subscriptions where id = :'owner_sub_id'::uuid)
    || '|' || (select count(*)::int from public.notification_push_deliveries where subscription_id = :'owner_sub_id'::uuid),
  '0|0',
  'a subscription the push service reports gone is deleted, with its ledger rows'
);

select * from finish();
rollback;
