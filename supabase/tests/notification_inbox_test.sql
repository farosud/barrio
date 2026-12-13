-- Ticket 021: the in-app inbox. A member reads only their own notices and
-- can't insert, delete or alter them; mark_notifications_read() sets
-- read_at only, only on the caller's own rows (one, or all); the per-type
-- in_app_enabled switch hides a kind from the inbox and the unread count
-- without touching email_enabled; decide_approval() now notifies the
-- proposer; create_scout_invites() writes a dedupe_key, and a scout notice
-- only shows while its invite is visible. Fixture slug 'faro-test-021' -
-- never 'faro' (seeded) or 'faro-test'.
begin;
select plan(41);

select test_helpers.create_community('faro-test-021') as faro_id \gset

select test_helpers.create_user('owner021') as owner_id \gset
select test_helpers.create_user('other021') as other_id \gset
select test_helpers.create_user('organizer021') as organizer_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'owner_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'other_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'organizer_id'::uuid, 'casual_meetup', 'plan 021', now() + interval '3 days', 10, 'published')
returning id as event_id \gset

-- Fixture notices, inserted directly (as the superuser the test connects
-- as) with explicit created_at values: now() is constant inside this one
-- transaction, and the inbox orders by created_at.
insert into public.notifications (user_id, type, payload, created_at)
values (:'owner_id'::uuid, 'rsvp_confirmation', jsonb_build_object('event_id', :'event_id'::uuid), now() - interval '3 hours')
returning id as n1_id \gset

insert into public.notifications (user_id, type, payload, created_at)
values (:'owner_id'::uuid, 'event_changed', jsonb_build_object('event_id', :'event_id'::uuid, 'title', 'plan 021'), now() - interval '2 hours')
returning id as n2_id \gset

insert into public.notifications (user_id, type, payload, created_at)
values (:'owner_id'::uuid, 'reminder_24h', jsonb_build_object('event_id', :'event_id'::uuid), now() - interval '1 hour')
returning id as n3_id \gset

insert into public.notifications (user_id, type, payload, created_at)
values (:'other_id'::uuid, 'rsvp_confirmation', jsonb_build_object('event_id', :'event_id'::uuid), now() - interval '1 hour')
returning id as other_n_id \gset

-- Own notices only.
call test_helpers.authenticate_as(:'owner_id'::uuid);

select is(
  (select count(*)::int from public.notifications),
  3,
  'a member reads exactly their own notices'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'other_id'::uuid),
  0,
  'a member cannot read someone else''s notices'
);

select is(
  (select count(*)::int from public.get_inbox_notifications()),
  3,
  'the inbox lists the member''s own notices'
);

select is(
  (select type from public.get_inbox_notifications(1)),
  'reminder_24h',
  'the inbox is newest first'
);

select is(
  public.get_unread_notification_count(),
  3,
  'every new notice counts as unread'
);

-- A client cannot insert, alter or delete a notice.
select throws_ok(
  format($sql$insert into public.notifications (user_id, type, payload) values (%L, 'rsvp_confirmation', '{}'::jsonb)$sql$, :'owner_id'::uuid),
  'new row violates row-level security policy for table "notifications"',
  'a member cannot insert a notice, not even for themself'
);

select lives_ok(
  format($sql$update public.notifications set type = 'hacked', payload = '{"hacked": true}'::jsonb, read_at = now() where id = %L$sql$, :'n1_id'::uuid),
  'a direct update matches no row (there is no update policy)'
);

select lives_ok(
  format($sql$delete from public.notifications where user_id = %L$sql$, :'owner_id'::uuid),
  'a direct delete matches no row (there is no delete policy)'
);

call test_helpers.clear_authentication();

select is(
  (select type || '|' || (payload ->> 'event_id') || '|' || coalesce(read_at::text, 'unread') from public.notifications where id = :'n1_id'::uuid),
  'rsvp_confirmation|' || :'event_id' || '|unread',
  'the direct update changed neither type, payload nor read_at'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'owner_id'::uuid),
  3,
  'the direct delete removed nothing'
);

-- mark_notifications_read(): one notice.
call test_helpers.authenticate_as(:'owner_id'::uuid);

select is(
  public.mark_notifications_read(array[:'n1_id'::uuid]),
  1,
  'marking one notice read reports one row'
);

select is(
  public.get_unread_notification_count(),
  2,
  'the unread count drops by one'
);

select is(
  public.mark_notifications_read(array[:'n1_id'::uuid]),
  0,
  'marking an already-read notice again changes nothing'
);

select is(
  public.mark_notifications_read(array[:'other_n_id'::uuid]),
  0,
  'someone else''s notice id is ignored'
);

call test_helpers.clear_authentication();

select ok(
  (select read_at is null from public.notifications where id = :'other_n_id'::uuid),
  'the other member''s notice is still unread'
);

select ok(
  (select read_at is not null and type = 'rsvp_confirmation' and payload = jsonb_build_object('event_id', :'event_id'::uuid)
     from public.notifications where id = :'n1_id'::uuid),
  'marking read set read_at and left type and payload alone'
);

-- in_app_enabled: switching 'reminder' off hides reminder_24h (and 2h).
call test_helpers.authenticate_as(:'owner_id'::uuid);

select lives_ok(
  format($sql$insert into public.notification_preferences (user_id, type, in_app_enabled) values (%L, 'reminder', false)$sql$, :'owner_id'::uuid),
  'a member can switch a kind off for their inbox'
);

select is(
  (select count(*)::int from public.get_inbox_notifications()),
  2,
  'a switched-off kind disappears from the inbox'
);

select is(
  public.get_unread_notification_count(),
  1,
  'a switched-off kind no longer counts as unread'
);

-- mark all.
select is(
  public.mark_notifications_read(),
  1,
  'mark all marks every unread notice in the inbox'
);

select is(
  public.get_unread_notification_count(),
  0,
  'nothing is unread after mark all'
);

call test_helpers.clear_authentication();

select ok(
  (select read_at is null from public.notifications where id = :'n3_id'::uuid),
  'mark all leaves a hidden kind''s notice untouched'
);

call test_helpers.authenticate_as(:'owner_id'::uuid);

select lives_ok(
  format($sql$update public.notification_preferences set in_app_enabled = true where user_id = %L and type = 'reminder'$sql$, :'owner_id'::uuid),
  'a member can switch the kind back on'
);

select is(
  public.get_unread_notification_count(),
  1,
  'switching a kind back on brings its notices back'
);

select is(
  (select email_enabled from public.notification_preferences where user_id = :'owner_id'::uuid and type = 'reminder'),
  true,
  'the in-app switch never changed the email preference'
);

select lives_ok(
  format($sql$insert into public.notification_preferences (user_id, type, in_app_enabled) values (%L, 'plan_decision', false)$sql$, :'owner_id'::uuid),
  'the new in-app-only preference types are accepted'
);

select throws_ok(
  format($sql$insert into public.notification_preferences (user_id, type, in_app_enabled) values (%L, 'made_up', false)$sql$, :'owner_id'::uuid),
  'new row for relation "notification_preferences" violates check constraint "notification_preferences_type_check"',
  'an unknown preference type is still rejected'
);

call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'other_id'::uuid);

select is(
  (select count(*)::int from public.get_inbox_notifications()) || ':' || public.get_unread_notification_count(),
  '1:1',
  'the other member''s inbox and unread count hold only their own notice'
);

call test_helpers.clear_authentication();

select ok(
  not has_function_privilege('anon', 'public.mark_notifications_read(uuid[])', 'execute')
    and not has_function_privilege('anon', 'public.get_inbox_notifications(integer)', 'execute')
    and not has_function_privilege('anon', 'public.get_unread_notification_count()', 'execute'),
  'the inbox functions are not callable without a session'
);

-- decide_approval(): the proposer is told.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'owner_id'::uuid, 'workshop', 'taller 021 uno', now() + interval '3 days', 10, 'pending_approval')
returning id as workshop1_id \gset
insert into public.approvals (event_id, status) values (:'workshop1_id'::uuid, 'pending');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'owner_id'::uuid, 'workshop', 'taller 021 dos', now() + interval '4 days', 10, 'pending_approval')
returning id as workshop2_id \gset
insert into public.approvals (event_id, status) values (:'workshop2_id'::uuid, 'pending');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'owner_id'::uuid, 'workshop', 'taller 021 tres', now() + interval '5 days', 10, 'pending_approval')
returning id as workshop3_id \gset
insert into public.approvals (event_id, status) values (:'workshop3_id'::uuid, 'pending');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'organizer_id'::uuid, 'workshop', 'taller 021 propio', now() + interval '6 days', 10, 'pending_approval')
returning id as own_workshop_id \gset
insert into public.approvals (event_id, status) values (:'own_workshop_id'::uuid, 'pending');

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select public.decide_approval(:'workshop1_id'::uuid, 'approve', null);
select public.decide_approval(:'workshop2_id'::uuid, 'decline', 'no por ahora');
select public.decide_approval(:'workshop3_id'::uuid, 'request_changes', 'falta el cupo');
select public.decide_approval(:'own_workshop_id'::uuid, 'approve', null);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.notifications where user_id = :'owner_id'::uuid and type = 'plan_approved'),
  1,
  'approving a proposal writes one plan_approved notice for the proposer'
);

select is(
  (select dedupe_key from public.notifications where user_id = :'owner_id'::uuid and type = 'plan_approved'),
  'plan_approved:' || :'workshop1_id',
  'the approval notice carries a dedupe_key per approval'
);

select is(
  (select payload ->> 'title' from public.notifications where user_id = :'owner_id'::uuid and type = 'plan_approved'),
  'taller 021 uno',
  'the approval notice names the plan'
);

select is(
  (select (payload ->> 'reason') || '|' || dedupe_key from public.notifications where user_id = :'owner_id'::uuid and type = 'plan_declined'),
  'no por ahora|plan_declined:' || :'workshop2_id',
  'declining writes a plan_declined notice with the reviewer''s note and its own dedupe_key'
);

select is(
  (select payload ->> 'reason' from public.notifications where user_id = :'owner_id'::uuid and type = 'plan_changes_requested'),
  'falta el cupo',
  'requesting changes writes a plan_changes_requested notice with the note'
);

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select public.decide_approval(:'workshop3_id'::uuid, 'approve', null);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.notifications
    where user_id = :'owner_id'::uuid and type = 'plan_approved' and payload ->> 'event_id' = :'workshop3_id'),
  1,
  'approving after requested changes notifies the proposer again'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'organizer_id'::uuid),
  0,
  'a reviewer deciding on their own proposal gets no notice'
);

-- 'plan_decision' was switched off above: it covers all three decision kinds.
call test_helpers.authenticate_as(:'owner_id'::uuid);
select is(
  (select count(*)::int from public.get_inbox_notifications() where type like 'plan_%'),
  0,
  'the plan_decision switch hides approved, declined and changes-requested notices'
);
call test_helpers.clear_authentication();

-- create_scout_invites(): one notice per invite, with a dedupe_key, shown
-- only while the invite is visible. Same fixture shape as
-- scout_invites_test.sql (a shared interest with a dinner plan).
update public.profiles set interests = array['cenas con gente nueva'] where user_id = :'owner_id'::uuid;

insert into public.events (community_id, host_id, type, title, start_at, max_people, status, audience)
values (:'faro_id'::uuid, :'organizer_id'::uuid, 'dinner', 'cena scout 021', '2026-12-19 21:00:00-03', 8, 'published', 'scout')
returning id as scout_event_id \gset
insert into public.approvals (event_id, status) values (:'scout_event_id'::uuid, 'not_required');

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select public.create_scout_invites(:'scout_event_id'::uuid, array[:'owner_id'::uuid]);
select public.create_scout_invites(:'scout_event_id'::uuid, array[:'owner_id'::uuid]);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.notifications where user_id = :'owner_id'::uuid and type = 'scout_invite'),
  1,
  'inviting the same member twice still writes one scout_invite notice'
);

select is(
  (select dedupe_key from public.notifications where user_id = :'owner_id'::uuid and type = 'scout_invite'),
  'scout_invite:' || :'scout_event_id' || ':' || :'owner_id',
  'the scout notice carries a dedupe_key per invite'
);

call test_helpers.authenticate_as(:'owner_id'::uuid);
select is(
  (select count(*)::int from public.get_inbox_notifications() where type = 'scout_invite'),
  1,
  'a scout notice shows while its invite is visible'
);
call test_helpers.clear_authentication();

update public.event_invites set status = 'revoked'
  where event_id = :'scout_event_id'::uuid and user_id = :'owner_id'::uuid;

call test_helpers.authenticate_as(:'owner_id'::uuid);
select is(
  (select count(*)::int from public.get_inbox_notifications() where type = 'scout_invite'),
  0,
  'a scout notice disappears once its invite is revoked'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
