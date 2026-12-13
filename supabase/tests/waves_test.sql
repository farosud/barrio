-- Ticket 018: waves - create/schedule/open/close, links gated by wave
-- status, the wave tag on members, the "ya entrás" notices (blocks both
-- ways, size cap, once per person), limits, and the preference type.
-- Fixture slugs faro-test-018 and faro-test-018-other - never the real
-- seeded 'faro' or the shared 'faro-test'. All people are invented.
begin;
select plan(88);

select test_helpers.create_community('faro-test-018', 'faro test 018') as c_id \gset
select test_helpers.create_community('faro-test-018-other', 'faro test 018 other') as o_id \gset

select test_helpers.create_user('admin018') as admin_id \gset
select test_helpers.create_user('org018') as org_id \gset
select test_helpers.create_user('member018') as member_id \gset
select test_helpers.create_user('outsider018') as outsider_id \gset
select test_helpers.create_user('otheradmin018') as oadmin_id \gset
select test_helpers.create_user('j1018') as j1_id \gset
select test_helpers.create_user('j2018') as j2_id \gset
select test_helpers.create_user('j3018') as j3_id \gset
select test_helpers.create_user('j4018') as j4_id \gset
select test_helpers.create_user('blocked018') as blocked_id \gset
select test_helpers.create_user('blocker018') as blocker_id \gset
select test_helpers.create_user('linkblocked018') as linkblocked_id \gset
select test_helpers.create_user('latemember018') as late_id \gset
select test_helpers.create_user('cap018') as cap_id \gset
select test_helpers.create_user('unverified018') as unverified_id \gset

update public.users set email_verified_at = now() where id <> :'unverified_id'::uuid;

select test_helpers.add_membership(:'c_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'c_id'::uuid, :'org_id'::uuid, 'organizer');
select test_helpers.add_membership(:'c_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'o_id'::uuid, :'oadmin_id'::uuid, 'admin');

-- admin blocked one person, another person blocked the admin, the member
-- blocked a third (the member's link is the one that third person waits on).
insert into public.blocks (blocker_id, blocked_id) values
  (:'admin_id'::uuid, :'blocked_id'::uuid),
  (:'blocker_id'::uuid, :'admin_id'::uuid),
  (:'member_id'::uuid, :'linkblocked_id'::uuid);

-- Who may manage waves ------------------------------------------------------
call test_helpers.authenticate_as(:'org_id'::uuid);
select throws_ok(
  format('select public.create_wave(%L, %L, %L, 10, null)', :'c_id', 'ola org', 'org'),
  'solo las y los admins manejan las tandas',
  'an organizer cannot create a wave'
);
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format('select public.create_wave(%L, %L, %L, 10, null)', :'c_id', 'ola member', 'member'),
  'solo las y los admins manejan las tandas',
  'a member cannot create a wave'
);
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format('select public.create_wave(%L, %L, %L, 10, null)', :'c_id', 'ola afuera', 'afuera'),
  'solo las y los admins manejan las tandas',
  'a non-member cannot create a wave'
);

-- Creating and validating -----------------------------------------------------
call test_helpers.authenticate_as(:'admin_id'::uuid);
select id as w1_id from public.create_wave(:'c_id'::uuid, '  Ola Uno ', ' Founders ', 10, now() + interval '7 days') \gset
select throws_ok(
  format('select public.create_wave(%L, %L, %L, 5, null)', :'c_id', 'OLA UNO', 'otra'),
  'ya hay una tanda con ese nombre',
  'a name already used in the community is refused, whatever its case'
);
select id as w2_id from public.create_wave(:'c_id'::uuid, 'ola dos', 'devs', 1, now() + interval '8 days') \gset
select id as w3_id from public.create_wave(:'c_id'::uuid, 'ola tres', 'runners', 1, null) \gset
select id as w4_id from public.create_wave(:'c_id'::uuid, 'ola cuatro', 'readers', 50, now() + interval '9 days') \gset
select id as w5_id from public.create_wave(:'c_id'::uuid, 'ola cinco', 'readers-2', 50, null) \gset

select is(
  (select name || '/' || cohort_tag || '/' || status::text || '/' || size from public.waves where id = :'w1_id'::uuid),
  'Ola Uno/founders/scheduled/10',
  'a wave stores a trimmed name, a lowercase tag, its size and starts scheduled'
);
select throws_ok(
  format('select public.create_wave(%L, %L, %L, 5, null)', :'c_id', 'mala etiqueta', 'Mala Etiqueta!'),
  'la etiqueta usa minúsculas, números y guiones (hasta 30 caracteres)',
  'a tag with spaces or symbols is refused'
);
select throws_ok(
  format('select public.create_wave(%L, %L, %L, 0, null)', :'c_id', 'tamaño cero', 'cero'),
  'el tamaño de la tanda va de 1 a 5000',
  'a size of 0 is refused'
);
select throws_ok(
  format('select public.create_wave(%L, %L, %L, 5001, null)', :'c_id', 'tamaño grande', 'grande'),
  'el tamaño de la tanda va de 1 a 5000',
  'a size over 5000 is refused'
);
select throws_ok(
  format('select public.create_wave(%L, %L, %L, 5, now() - interval ''1 hour'')', :'c_id', 'fecha pasada', 'pasada'),
  'la fecha de apertura tiene que ser futura',
  'a past open date is refused'
);
select throws_ok(
  format('select public.create_wave(%L, %L, %L, 5, null)', :'c_id', '   ', 'vacia'),
  'ponele un nombre a la tanda (hasta 60 caracteres)',
  'a blank name is refused'
);
select throws_ok(
  format('select public.create_wave(%L, %L, %L, 5, null)', :'c_id', 'ola seis', 'seis'),
  'creaste muchas tandas hoy. probá de nuevo mañana',
  'a sixth wave in 24 hours is refused'
);

-- Who can read waves --------------------------------------------------------
select is((select count(*)::int from public.waves where community_id = :'c_id'::uuid), 5, 'the admin reads the waves');
call test_helpers.authenticate_as(:'org_id'::uuid);
select is((select count(*)::int from public.waves where community_id = :'c_id'::uuid), 5, 'an organizer reads the waves');
call test_helpers.authenticate_as(:'member_id'::uuid);
select is((select count(*)::int from public.waves where community_id = :'c_id'::uuid), 0, 'a member does not read waves');
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is((select count(*)::int from public.waves where community_id = :'c_id'::uuid), 0, 'a non-member does not read waves');

-- Another community's admin can do nothing here ------------------------------
call test_helpers.authenticate_as(:'oadmin_id'::uuid);
select throws_ok(
  format('select public.open_wave(%L)', :'w1_id'),
  'no encontramos esa tanda',
  'the admin of another community cannot open this wave'
);
select throws_ok(
  format('select public.close_wave(%L)', :'w1_id'),
  'no encontramos esa tanda',
  'the admin of another community cannot close this wave'
);
select id as ow_id from public.create_wave(:'o_id'::uuid, 'ola otra', 'otra', 10, now() + interval '3 days') \gset
select code as ol_code from public.create_wave_invite(:'ow_id'::uuid, null) \gset
select id as o_invite_id from public.create_invite(:'o_id'::uuid, null, null) \gset

-- Links ---------------------------------------------------------------------
call test_helpers.authenticate_as(:'org_id'::uuid);
select throws_ok(
  format('select public.create_wave_invite(%L, null)', :'w1_id'),
  'no encontramos esa tanda',
  'an organizer cannot create a wave link'
);

call test_helpers.authenticate_as(:'admin_id'::uuid);
select id as l1_id, code as l1_code from public.create_wave_invite(:'w1_id'::uuid, null) \gset
select id as l2_id, code as l2_code from public.create_wave_invite(:'w2_id'::uuid, null) \gset
select id as l3_id, code as l3_code from public.create_wave_invite(:'w3_id'::uuid, null) \gset
select id as l4_id, code as l4_code from public.create_wave_invite(:'w4_id'::uuid, null) \gset
select id as l5_id, code as l5_code from public.create_wave_invite(:'w5_id'::uuid, null) \gset

select is(
  (select wave_id from public.invites where id = :'l1_id'::uuid),
  :'w1_id'::uuid,
  'a link created for a wave is attached to it'
);
select throws_ok(
  format('select public.create_wave_invite(%L, 0)', :'w1_id'),
  'los usos tienen que ser un número positivo',
  'a link with zero uses is refused'
);

call test_helpers.authenticate_as(:'member_id'::uuid);
select id as m_invite_id, code as m_code from public.create_invite(:'c_id'::uuid, null, null) \gset
select id as plain_invite_id, code as plain_code from public.create_invite(:'c_id'::uuid, null, null) \gset

call test_helpers.authenticate_as(:'org_id'::uuid);
select throws_ok(
  format('select public.attach_invite_to_wave(%L, %L)', :'m_invite_id', :'w1_id'),
  'no encontramos esa tanda',
  'an organizer cannot attach a link to a wave'
);

call test_helpers.authenticate_as(:'admin_id'::uuid);
select is(
  (select wave_id from public.attach_invite_to_wave(:'m_invite_id'::uuid, :'w1_id'::uuid)),
  :'w1_id'::uuid,
  'the admin attaches a member''s link to a wave'
);
select throws_ok(
  format('select public.attach_invite_to_wave(%L, %L)', :'o_invite_id', :'w1_id'),
  'no encontramos ese link',
  'a link of another community cannot be attached'
);
select throws_ok(
  format('select public.attach_invite_to_wave(%L, %L)', :'m_invite_id', :'w2_id'),
  'ese link ya es de otra tanda',
  'a link already in a wave cannot be moved to another'
);

-- Links do not work before the wave opens -------------------------------------
call test_helpers.authenticate_as(:'j1_id'::uuid);
select is(
  (select is_valid::text || '/' || reason::text from public.get_invite_preview(:'l1_code')),
  'false/not_open_yet',
  'the preview of a scheduled wave link says the wave has not opened'
);
select is(
  (select is_valid::text || '/' || reason::text from public.get_invite_preview(:'m_code')),
  'false/not_open_yet',
  'a member''s link attached to a scheduled wave is closed too'
);
select is(
  (select joined::text || '/' || reason::text from public.redeem_invite(:'l1_code')),
  'false/not_open_yet',
  'redeeming a scheduled wave link does not join'
);
call test_helpers.clear_authentication();
select is(
  (select count(*)::int from public.memberships where user_id = :'j1_id'::uuid),
  0,
  'and creates no membership'
);
select is(
  (select is_valid from public.get_invite_preview(:'plain_code')),
  true,
  'a link outside any wave still works'
);

-- Waiting for a wave ----------------------------------------------------------
call test_helpers.authenticate_as(:'j1_id'::uuid);
select is(public.wait_for_wave(:'l1_code'), 'waiting', 'a verified person can wait for a scheduled wave');
select is(public.wait_for_wave(:'l1_code'), 'waiting', 'waiting twice is the same as once');
select is((select count(*)::int from public.wave_waitlist where user_id = :'j1_id'::uuid), 1, 'and keeps one row');
select is(public.wait_for_wave('NOPE000000'), 'not_available', 'an unknown code is not available');
select is(public.wait_for_wave(:'plain_code'), 'not_available', 'a link with no wave has nothing to wait for');
call test_helpers.authenticate_as(:'member_id'::uuid);
select is(public.wait_for_wave(:'l1_code'), 'already_member', 'a member has nothing to wait for');
call test_helpers.authenticate_as(:'unverified_id'::uuid);
select throws_ok(
  format('select public.wait_for_wave(%L)', :'l1_code'),
  'confirmá tu email primero',
  'an unverified person cannot wait'
);

call test_helpers.authenticate_as(:'j2_id'::uuid);
select public.wait_for_wave(:'l1_code');
call test_helpers.authenticate_as(:'j3_id'::uuid);
select public.wait_for_wave(:'m_code');
call test_helpers.authenticate_as(:'blocked_id'::uuid);
select public.wait_for_wave(:'l1_code');
call test_helpers.authenticate_as(:'blocker_id'::uuid);
select public.wait_for_wave(:'l1_code');
call test_helpers.authenticate_as(:'linkblocked_id'::uuid);
select is(public.wait_for_wave(:'m_code'), 'waiting', 'a person blocked by the link owner still gets "waiting" - the answer never shows a block');
call test_helpers.authenticate_as(:'late_id'::uuid);
select public.wait_for_wave(:'l1_code');
call test_helpers.clear_authentication();
select test_helpers.add_membership(:'c_id'::uuid, :'late_id'::uuid, 'member');

-- Five waits at a time ----------------------------------------------------------
call test_helpers.authenticate_as(:'cap_id'::uuid);
select public.wait_for_wave(:'l1_code');
select public.wait_for_wave(:'l2_code');
select public.wait_for_wave(:'l3_code');
select public.wait_for_wave(:'l4_code');
select is(public.wait_for_wave(:'l5_code'), 'waiting', 'the fifth wait is accepted');
select is(public.wait_for_wave(:'ol_code'), 'too_many_waiting', 'the sixth wait is refused');
call test_helpers.clear_authentication();

-- Opening ---------------------------------------------------------------------
call test_helpers.authenticate_as(:'org_id'::uuid);
select throws_ok(
  format('select public.open_wave(%L)', :'w1_id'),
  'no encontramos esa tanda',
  'an organizer cannot open a wave'
);
call test_helpers.authenticate_as(:'admin_id'::uuid);
select is((select count(*)::int from public.wave_waitlist where wave_id = :'w1_id'::uuid), 0, 'the admin cannot read who is waiting');
select is(public.open_wave(:'w1_id'::uuid), 'opened', 'the admin opens a wave in one action');
select is(public.open_wave(:'w1_id'::uuid), 'already_open', 'opening again changes nothing');
call test_helpers.clear_authentication();

select is(
  (select status::text from public.waves where id = :'w1_id'::uuid),
  'open',
  'the wave is open'
);
select is(
  (select count(*)::int from public.notifications where type = 'wave_open' and payload ->> 'community_slug' = 'faro-test-018'),
  4,
  'opening notified the four people who could be told'
);
select is(
  (select count(*)::int from public.notifications where type = 'wave_open' and user_id = :'j1_id'::uuid and payload ->> 'invite_code' = :'l1_code'),
  1,
  'a waiting person gets one notice with the link they waited on'
);
select is(
  (select payload ->> 'invite_code' from public.notifications where type = 'wave_open' and user_id = :'j3_id'::uuid),
  :'m_code',
  'and the member''s link when that is the one they waited on'
);
select is(
  (select count(*)::int from public.notifications
    where type = 'wave_open' and user_id in (:'blocked_id'::uuid, :'blocker_id'::uuid, :'linkblocked_id'::uuid, :'late_id'::uuid)),
  0,
  'nobody with a block either way with the admin or the link owner is notified, nor someone who already joined'
);
select is(
  (select count(*)::int from jsonb_object_keys((select payload from public.notifications where type = 'wave_open' and user_id = :'j1_id'::uuid))),
  4,
  'the notice carries the community and the link only - no admin, no wave, no blocks'
);
select is(
  (select count(*)::int from public.wave_waitlist where wave_id = :'w1_id'::uuid and notified_at is not null),
  4,
  'each notified person is marked'
);

-- The inbox and its switch -----------------------------------------------------
call test_helpers.authenticate_as(:'j3_id'::uuid);
select is(
  (select count(*)::int from public.get_inbox_notifications() where type = 'wave_open'),
  1,
  'the notice shows in the inbox'
);
select lives_ok(
  format($sql$insert into public.notification_preferences (user_id, type, in_app_enabled) values (%L, 'wave_open', false)$sql$, :'j3_id'::uuid),
  'wave_open is a valid preference type'
);
select is(
  (select count(*)::int from public.get_inbox_notifications() where type = 'wave_open'),
  0,
  'switching it off hides the notice'
);
select lives_ok(
  format($sql$insert into public.notification_preferences (user_id, type, in_app_enabled) values (%L, 'announcement', false)$sql$, :'j3_id'::uuid),
  'the types from ticket 025 are still valid'
);
select throws_ok(
  format($sql$insert into public.notification_preferences (user_id, type, in_app_enabled) values (%L, 'made_up', false)$sql$, :'j3_id'::uuid),
  'new row for relation "notification_preferences" violates check constraint "notification_preferences_type_check"',
  'an unknown preference type is still rejected'
);
call test_helpers.clear_authentication();

-- Links work once the wave is open; members carry the tag -----------------------
call test_helpers.authenticate_as(:'j1_id'::uuid);
select is(
  (select is_valid from public.get_invite_preview(:'l1_code')),
  true,
  'the link of an open wave is valid'
);
select is(
  (select joined from public.redeem_invite(:'l1_code')),
  true,
  'redeeming it joins'
);
select is(
  (select wave_tag from public.wave_members where user_id = :'j1_id'::uuid and community_id = :'c_id'::uuid),
  'founders',
  'the new member carries the wave tag'
);
select is(
  (select role::text from public.memberships where user_id = :'j1_id'::uuid and community_id = :'c_id'::uuid),
  'member',
  'as a plain member'
);
call test_helpers.authenticate_as(:'member_id'::uuid);
select is(
  (select count(*)::int from public.wave_members where user_id = :'j1_id'::uuid),
  0,
  'another member does not read the tag'
);
call test_helpers.authenticate_as(:'org_id'::uuid);
select is(
  (select count(*)::int from public.wave_members where user_id = :'j1_id'::uuid and wave_id = :'w1_id'::uuid),
  1,
  'an organizer does'
);
call test_helpers.authenticate_as(:'j2_id'::uuid);
select is(
  (select joined from public.redeem_invite(:'m_code')),
  true,
  'a member''s link attached to an open wave joins and tags too'
);
select is(
  (select count(*)::int from public.wave_members where user_id = :'j2_id'::uuid and wave_tag = 'founders'),
  1,
  'with the wave''s tag'
);
call test_helpers.clear_authentication();
select is(
  (select use_count from public.invites where id = :'l1_id'::uuid),
  1,
  'the link''s use count went up once'
);

-- Size cap: earliest first on opening, and a full wave stops joining ------------------
call test_helpers.authenticate_as(:'j4_id'::uuid);
select public.wait_for_wave(:'l2_code');
call test_helpers.authenticate_as(:'blocked_id'::uuid);
select public.wait_for_wave(:'l2_code');
call test_helpers.clear_authentication();
update public.wave_waitlist set created_at = now() - interval '2 hours'
  where wave_id = :'w2_id'::uuid and user_id = :'j4_id'::uuid;

call test_helpers.authenticate_as(:'admin_id'::uuid);
select is(public.open_wave(:'w2_id'::uuid), 'opened', 'a second wave opens');
select is(public.open_wave(:'w3_id'::uuid), 'opened', 'a third wave opens');
select throws_ok(
  format('select public.open_wave(%L)', :'w4_id'),
  'ya abriste 3 tandas hoy. probá de nuevo mañana',
  'a fourth wave in 24 hours is refused'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.notifications where type = 'wave_open' and payload ->> 'invite_code' = :'l2_code'),
  1,
  'a wave of size 1 notifies only one waiting person'
);
select is(
  (select user_id from public.notifications where type = 'wave_open' and payload ->> 'invite_code' = :'l2_code'),
  :'j4_id'::uuid,
  'the one who waited first'
);

call test_helpers.authenticate_as(:'j3_id'::uuid);
select is(
  (select joined from public.redeem_invite(:'l3_code')),
  true,
  'the one place of a size-1 wave is taken'
);
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is(
  (select joined::text || '/' || reason::text from public.redeem_invite(:'l3_code')),
  'false/wave_full',
  'the next person finds the wave full'
);
select is(
  (select is_valid::text || '/' || reason::text from public.get_invite_preview(:'l3_code')),
  'false/wave_full',
  'the preview says so too'
);
call test_helpers.clear_authentication();

-- Rescheduling and rotating ------------------------------------------------------
call test_helpers.authenticate_as(:'org_id'::uuid);
select throws_ok(
  format('select public.reschedule_wave(%L, now() + interval ''30 days'')', :'w4_id'),
  'no encontramos esa tanda',
  'an organizer cannot reschedule'
);
call test_helpers.authenticate_as(:'admin_id'::uuid);
select ok(
  (select opens_at > now() + interval '29 days' from public.reschedule_wave(:'w4_id'::uuid, now() + interval '30 days')),
  'the admin reschedules a wave that has not opened'
);
select throws_ok(
  format('select public.reschedule_wave(%L, now() + interval ''30 days'')', :'w2_id'),
  'solo se puede cambiar la fecha de una tanda que todavía no abrió',
  'an open wave cannot be rescheduled'
);
select throws_ok(
  format('select public.reschedule_wave(%L, now() - interval ''1 day'')', :'w4_id'),
  'la fecha de apertura tiene que ser futura',
  'a past date is refused'
);
select is(
  (select wave_id from public.rotate_invite_link(:'l4_id'::uuid)),
  :'w4_id'::uuid,
  'rotating a wave link keeps the new link in the wave'
);

-- Closing -----------------------------------------------------------------------
call test_helpers.authenticate_as(:'org_id'::uuid);
select throws_ok(
  format('select public.close_wave(%L)', :'w1_id'),
  'no encontramos esa tanda',
  'an organizer cannot close a wave'
);
call test_helpers.authenticate_as(:'admin_id'::uuid);
select is(public.close_wave(:'w1_id'::uuid), 'closed', 'the admin closes a wave');
select is(public.close_wave(:'w1_id'::uuid), 'already_closed', 'closing again changes nothing');
select throws_ok(
  format('select public.open_wave(%L)', :'w1_id'),
  'esa tanda ya se cerró',
  'a closed wave cannot reopen'
);
select throws_ok(
  format('select public.create_wave_invite(%L, null)', :'w1_id'),
  'esa tanda ya se cerró',
  'a closed wave takes no new links'
);
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is(
  (select joined::text || '/' || reason::text from public.redeem_invite(:'l1_code')),
  'false/wave_closed',
  'a closed wave''s link stops working'
);
call test_helpers.clear_authentication();
select is(
  (select count(*)::int from public.wave_members where user_id = :'j1_id'::uuid and wave_tag = 'founders'),
  1,
  'people who joined keep the tag'
);
select is(
  (select count(*)::int from public.memberships where user_id = :'j1_id'::uuid and community_id = :'c_id'::uuid),
  1,
  'and their membership'
);

-- The limit of 10 active waves ----------------------------------------------------
update public.waves set created_at = now() - interval '3 days' where community_id = :'c_id'::uuid;
call test_helpers.authenticate_as(:'admin_id'::uuid);
select lives_ok(
  format($sql$select public.create_wave(%L, 'extra ' || g, 'extra', 1, null) from generate_series(1, 5) g$sql$, :'c_id'),
  'five more waves can be created once the day is clear'
);
call test_helpers.clear_authentication();
update public.waves set created_at = now() - interval '3 days' where community_id = :'c_id'::uuid;
call test_helpers.authenticate_as(:'admin_id'::uuid);
select lives_ok(
  format($sql$select public.create_wave(%L, 'extra 6', 'extra', 1, null)$sql$, :'c_id'),
  'a tenth active wave can be created'
);
select throws_ok(
  format('select public.create_wave(%L, %L, %L, 5, null)', :'c_id', 'una de mas', 'mas'),
  'ya hay 10 tandas activas. cerrá una antes de crear otra',
  'an eleventh active wave is refused'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
