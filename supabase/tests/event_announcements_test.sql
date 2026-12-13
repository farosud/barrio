-- Ticket 025: host announcements to guests.
--
-- Covers: who may announce (host, co-host, organizer, admin yes; a plain
-- member, a going attendee and an organizer of another community no), who
-- receives it (going and maybe only - never waitlist, not_going, the
-- author, a non-member, or anyone with a block with the author or the
-- host), the payload and dedupe_key, the text rules (trimmed, 1 to 500
-- characters), the rate limit (3 per event per rolling 24 hours, per
-- event), cancelled / ended / unpublished plans, row level security on
-- event_announcements (reads and the absence of any direct write), and the
-- inbox with its in-app switch. Fixture slugs 'faro-test-025' and
-- 'faro-test-025-b' - never 'faro' (seeded) or 'faro-test'.
begin;
select plan(56);

select test_helpers.create_community('faro-test-025') as faro_id \gset
select test_helpers.create_community('faro-test-025-b') as faro_b_id \gset

select test_helpers.create_user('anhost025') as host_id \gset
select test_helpers.create_user('ancohost025') as cohost_id \gset
select test_helpers.create_user('anorganizer025') as organizer_id \gset
select test_helpers.create_user('anadmin025') as admin_id \gset
select test_helpers.create_user('anmember025') as member_id \gset
select test_helpers.create_user('angoing025') as going_id \gset
select test_helpers.create_user('anmaybe025') as maybe_id \gset
select test_helpers.create_user('anwaitlist025') as waitlist_id \gset
select test_helpers.create_user('annotgoing025') as notgoing_id \gset
select test_helpers.create_user('anblocked025') as blocked_id \gset
select test_helpers.create_user('anblocker025') as blocker_id \gset
select test_helpers.create_user('anauthorblock025') as authorblock_id \gset
select test_helpers.create_user('anexmember025') as exmember_id \gset
select test_helpers.create_user('anoutsider025') as outsider_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'cohost_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'faro_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'going_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'maybe_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'waitlist_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'notgoing_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'blocked_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'blocker_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'authorblock_id'::uuid, 'member');
-- exmember_id has an RSVP below but no membership: they left the community.
select test_helpers.add_membership(:'faro_b_id'::uuid, :'outsider_id'::uuid, 'organizer');

-- The plan everything happens on.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'asado 025', now() + interval '3 days', 20, 'published')
returning id as event_id \gset

insert into public.event_cohosts (event_id, user_id) values (:'event_id'::uuid, :'cohost_id'::uuid);

-- A second published plan: text rules, and "the limit is per event".
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'otro asado 025', now() + interval '4 days', 20, 'published')
returning id as event2_id \gset

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'asado cancelado 025', now() + interval '3 days', 20, 'cancelled')
returning id as event_cancelled_id \gset

insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'asado pasado 025', now() - interval '5 hours', now() - interval '1 hour', 20, 'published')
returning id as event_past_id \gset

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'workshop', 'taller pendiente 025', now() + interval '3 days', 20, 'pending_approval')
returning id as event_pending_id \gset

insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'host_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'cohost_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'going_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'maybe_id'::uuid, 'maybe');
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'event_id'::uuid, :'waitlist_id'::uuid, 'waitlist', 1);
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'notgoing_id'::uuid, 'not_going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'blocked_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'blocker_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'authorblock_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'exmember_id'::uuid, 'going');

-- Blocks, one in each direction with the host, and one with the co-host only.
insert into public.blocks (blocker_id, blocked_id) values (:'host_id'::uuid, :'blocked_id'::uuid);
insert into public.blocks (blocker_id, blocked_id) values (:'blocker_id'::uuid, :'host_id'::uuid);
insert into public.blocks (blocker_id, blocked_id) values (:'authorblock_id'::uuid, :'cohost_id'::uuid);

-- 1. The host announces. Reaches going, maybe, the co-host (going) and
-- authorblock (going, blocks the co-host but not the host): 4.
call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select recipient_count || ':' || remaining from public.post_event_announcement(:'event_id'::uuid, '  llevá abrigo, refresca  ')),
  '4:2',
  'the host can announce: 4 recipients, 2 announcements left today'
);
call test_helpers.clear_authentication();

select id as a1_id from public.event_announcements where event_id = :'event_id'::uuid and author_id = :'host_id'::uuid \gset

select is(
  (select body from public.event_announcements where id = :'a1_id'::uuid),
  'llevá abrigo, refresca',
  'the text is stored trimmed'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'going_id'::uuid and type = 'announcement'),
  1,
  'a going RSVP receives the announcement'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'maybe_id'::uuid and type = 'announcement'),
  1,
  'a maybe RSVP receives the announcement'
);

select is(
  (select count(*)::int from public.notifications
    where user_id in (:'waitlist_id'::uuid, :'notgoing_id'::uuid) and type = 'announcement'),
  0,
  'waitlist and not_going RSVPs do not receive it'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'host_id'::uuid and type = 'announcement'),
  0,
  'the author never receives their own announcement, even with a going RSVP'
);

select is(
  (select count(*)::int from public.notifications
    where user_id in (:'blocked_id'::uuid, :'blocker_id'::uuid) and type = 'announcement'),
  0,
  'a block with the host excludes the guest, in both directions'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'exmember_id'::uuid and type = 'announcement'),
  0,
  'a going RSVP of someone who is no longer a member receives nothing'
);

select is(
  (select dedupe_key from public.notifications where user_id = :'going_id'::uuid and type = 'announcement'),
  'announcement:' || :'a1_id' || ':' || :'going_id',
  'the notice carries dedupe_key announcement:<announcement>:<user>'
);

select ok(
  (select payload ->> 'announcement_id' = :'a1_id'
      and payload ->> 'event_id' = :'event_id'
      and payload ->> 'community_slug' = 'faro-test-025'
      and payload ->> 'title' = 'asado 025'
      and not (payload ? 'body')
      and not (payload ? 'preview')
     from public.notifications where user_id = :'going_id'::uuid and type = 'announcement'),
  'the payload names the plan and the announcement, and never carries the text'
);

-- 2. The co-host announces. Reaches going, maybe and the host (going); not
-- authorblock (block with this author).
call test_helpers.authenticate_as(:'cohost_id'::uuid);
select is(
  (select recipient_count || ':' || remaining from public.post_event_announcement(:'event_id'::uuid, 'cambio de parrilla')),
  '3:1',
  'a co-host can announce: 3 recipients, 1 left'
);
call test_helpers.clear_authentication();

select id as a2_id from public.event_announcements where event_id = :'event_id'::uuid and author_id = :'cohost_id'::uuid \gset

select is(
  (select count(*)::int from public.notifications where user_id = :'cohost_id'::uuid and type = 'announcement'),
  1,
  'the co-host got the host''s announcement and not their own'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'host_id'::uuid and type = 'announcement'),
  1,
  'the host (going) receives the co-host''s announcement'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'authorblock_id'::uuid and type = 'announcement'),
  1,
  'a guest who blocked the co-host got the host''s announcement only'
);

-- 3. An organizer announces: going, maybe, host, co-host, authorblock.
call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is(
  (select recipient_count || ':' || remaining from public.post_event_announcement(:'event_id'::uuid, 'aviso de la organización')),
  '5:0',
  'an organizer can announce: 5 recipients, none left'
);
call test_helpers.clear_authentication();

-- Rate limit: the 4th in 24 hours is refused.
call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format($sql$select public.post_event_announcement(%L, 'el cuarto')$sql$, :'event_id'::uuid),
  'ya se mandaron 3 avisos por este plan en las últimas 24 horas. probá más tarde',
  'a 4th announcement for the same plan within 24 hours is refused'
);

select is(
  public.event_announcements_remaining(:'event_id'::uuid),
  0,
  'the host has no announcements left for this plan'
);

-- The limit is per event: the second plan is untouched. Also the text rules.
select is(
  public.event_announcements_remaining(:'event2_id'::uuid),
  3,
  'another plan of the same host still has its 3'
);

select throws_ok(
  format($sql$select public.post_event_announcement(%L, E'  \n\t ')$sql$, :'event2_id'::uuid),
  'el aviso no puede estar vacío',
  'an empty (whitespace only) announcement is refused'
);

select throws_ok(
  format($sql$select public.post_event_announcement(%L, %L)$sql$, :'event2_id'::uuid, repeat('a', 501)),
  'el aviso puede tener hasta 500 caracteres',
  'an announcement of 501 characters is refused'
);

select lives_ok(
  format($sql$select public.post_event_announcement(%L, %L)$sql$, :'event2_id'::uuid, repeat('ñ', 500)),
  'an announcement of exactly 500 characters is accepted, while the first plan is at its limit'
);

select throws_ok(
  format($sql$select public.post_event_announcement(%L, 'hola')$sql$, :'event_cancelled_id'::uuid),
  'este plan se canceló, ya no se pueden mandar avisos',
  'no announcements on a cancelled plan'
);

select throws_ok(
  format($sql$select public.post_event_announcement(%L, 'hola')$sql$, :'event_past_id'::uuid),
  'este plan ya terminó, ya no se pueden mandar avisos',
  'no announcements on a plan that already ended'
);

select throws_ok(
  format($sql$select public.post_event_announcement(%L, 'hola')$sql$, :'event_pending_id'::uuid),
  'este plan todavía no está publicado',
  'no announcements on a plan that is not published yet'
);
call test_helpers.clear_authentication();

-- Who may not announce.
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format($sql$select public.post_event_announcement(%L, 'hola')$sql$, :'event2_id'::uuid),
  'solo quien organiza este plan puede avisar a los invitados',
  'a plain member cannot announce'
);
select is(
  public.event_announcements_remaining(:'event2_id'::uuid),
  0,
  'a plain member has no announcements to send'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'going_id'::uuid);
select throws_ok(
  format($sql$select public.post_event_announcement(%L, 'hola')$sql$, :'event2_id'::uuid),
  'solo quien organiza este plan puede avisar a los invitados',
  'a going attendee who does not manage the plan cannot announce'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format($sql$select public.post_event_announcement(%L, 'hola')$sql$, :'event2_id'::uuid),
  'no encontramos este plan',
  'an organizer of another community cannot announce here'
);
call test_helpers.clear_authentication();

select ok(
  not has_function_privilege('anon', 'public.post_event_announcement(uuid, text)', 'execute')
    and not has_function_privilege('anon', 'public.event_announcements_remaining(uuid)', 'execute'),
  'the announcement functions are not callable without a session'
);

-- Rolling window: once the oldest announcements are more than 24 hours
-- old, the plan gets room again. created_at is backdated here (now() is
-- constant inside this one transaction).
update public.event_announcements set created_at = now() - interval '25 hours'
  where id in (:'a1_id'::uuid, :'a2_id'::uuid);

call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  public.event_announcements_remaining(:'event_id'::uuid),
  2,
  'announcements older than 24 hours no longer count'
);

select is(
  (select recipient_count || ':' || remaining from public.post_event_announcement(:'event_id'::uuid, 'ya pasó un día')),
  '4:1',
  'the host can announce again after 24 hours'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'admin_id'::uuid);
select is(
  (select recipient_count || ':' || remaining from public.post_event_announcement(:'event_id'::uuid, 'aviso de admin')),
  '5:0',
  'an admin can announce'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.event_announcements where event_id = :'event_id'::uuid),
  5,
  'five announcements are stored for the plan (host, co-host, organizer, host, admin)'
);

-- Row level security on event_announcements: reads.
call test_helpers.authenticate_as(:'going_id'::uuid);
select is(
  (select count(*)::int from public.event_announcements where event_id = :'event_id'::uuid),
  5,
  'a going guest reads every announcement of the plan'
);
select is(
  (select count(*)::int from public.event_announcements where event_id = :'event2_id'::uuid),
  0,
  'a guest of one plan cannot read the announcements of a plan they have no RSVP for'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'maybe_id'::uuid);
select is(
  (select count(*)::int from public.event_announcements where event_id = :'event_id'::uuid),
  5,
  'a maybe guest reads every announcement of the plan'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select count(*)::int from public.event_announcements where event_id = :'event_id'::uuid),
  5,
  'the host reads every announcement of the plan'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'waitlist_id'::uuid);
select is(
  (select count(*)::int from public.event_announcements),
  0,
  'a waitlisted member reads none'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'notgoing_id'::uuid);
select is(
  (select count(*)::int from public.event_announcements),
  0,
  'a not_going member reads none'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'member_id'::uuid);
select is(
  (select count(*)::int from public.event_announcements),
  0,
  'a member with no RSVP reads none'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is(
  (select count(*)::int from public.event_announcements),
  0,
  'someone outside the community reads none'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'exmember_id'::uuid);
select is(
  (select count(*)::int from public.event_announcements),
  0,
  'a going RSVP without a membership reads none'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'blocked_id'::uuid);
select is(
  (select count(*)::int from public.event_announcements),
  0,
  'a guest the host blocked reads none'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'blocker_id'::uuid);
select is(
  (select count(*)::int from public.event_announcements),
  0,
  'a guest who blocked the host reads none'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'authorblock_id'::uuid);
select is(
  (select count(*)::int from public.event_announcements where event_id = :'event_id'::uuid),
  4,
  'a guest who blocked the co-host reads every announcement except the co-host''s'
);
select is(
  (select count(*)::int from public.event_announcements where author_id = :'cohost_id'::uuid),
  0,
  'the co-host''s announcement is hidden from the guest who blocked them'
);
call test_helpers.clear_authentication();

-- Row level security: no direct write, not even for the host.
call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format(
    $sql$insert into public.event_announcements (event_id, author_id, body) values (%L, %L, 'directo')$sql$,
    :'event_id'::uuid, :'host_id'::uuid
  ),
  'new row violates row-level security policy for table "event_announcements"',
  'nobody can insert an announcement directly, not even the host'
);

select lives_ok(
  format($sql$update public.event_announcements set body = 'editado' where id = %L$sql$, :'a1_id'::uuid),
  'a direct update matches no row (there is no update policy)'
);

select lives_ok(
  format($sql$delete from public.event_announcements where event_id = %L$sql$, :'event_id'::uuid),
  'a direct delete matches no row (there is no delete policy)'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int || ':' || (select body from public.event_announcements where id = :'a1_id'::uuid)
     from public.event_announcements where event_id = :'event_id'::uuid),
  '5:llevá abrigo, refresca',
  'the direct update and delete changed nothing'
);

-- The inbox and its in-app switch. going_id received all five.
select is(
  public.notification_preference_type('announcement'),
  'announcement',
  'the announcement kind has its own preference type'
);

call test_helpers.authenticate_as(:'going_id'::uuid);
select is(
  (select count(*)::int from public.get_inbox_notifications() where type = 'announcement') || ':' || public.get_unread_notification_count(),
  '5:5',
  'the announcements show in the guest''s inbox and count as unread'
);

select lives_ok(
  format($sql$insert into public.notification_preferences (user_id, type, in_app_enabled) values (%L, 'announcement', false)$sql$, :'going_id'::uuid),
  'a member can switch announcements off for their inbox'
);

select is(
  (select count(*)::int from public.get_inbox_notifications() where type = 'announcement') || ':' || public.get_unread_notification_count(),
  '0:0',
  'the in-app switch hides announcements from the inbox and the unread count'
);

select lives_ok(
  format($sql$insert into public.notification_preferences (user_id, type, in_app_enabled) values (%L, 'plan_decision', false)$sql$, :'going_id'::uuid),
  'the existing preference types are still accepted'
);
call test_helpers.clear_authentication();

-- A guest who changes their mind stops reading the plan's announcements.
update public.rsvps set status = 'not_going' where event_id = :'event_id'::uuid and user_id = :'maybe_id'::uuid;

call test_helpers.authenticate_as(:'maybe_id'::uuid);
select is(
  (select count(*)::int from public.event_announcements),
  0,
  'a guest who switched to not_going no longer reads the announcements'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
