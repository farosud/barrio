-- Ticket p0g-12 (spec 3.22) acceptance criteria: anon, a plain member and a
-- community admin who isn't platform staff are all denied reading
-- platform_staff/platform_staff_audit_log and calling every admin_*
-- function; platform staff can read both tables and call every function;
-- every successful staff action writes exactly one audit row with the
-- given reason; an empty/missing reason is rejected by the database, not
-- just the UI; a platform-suspended user fails is_member_of/
-- is_organizer_or_admin/manages_event immediately; a suspended community
-- is invisible to get_community_landing/join_public_community/
-- request_to_join for a non-member. Uses 'faro-test-p0g11-*' fixture
-- slugs, never the seeded 'faro'.
begin;
select plan(43);

select test_helpers.create_user('staff') as staff_id \gset
select test_helpers.create_user('member') as member_id \gset
select test_helpers.create_user('comm-admin') as admin_id \gset
select test_helpers.create_user('outsider1') as outsider1_id \gset
select test_helpers.create_user('outsider2') as outsider2_id \gset

select test_helpers.create_community('faro-test-p0g11-a') as community_id \gset
select test_helpers.create_community('faro-test-p0g11-b') as community2_id \gset

select test_helpers.add_membership(:'community_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'community_id'::uuid, :'admin_id'::uuid, 'admin');

-- Staff is granted by direct SQL only - exactly what the ticket file's
-- "granting staff access" snippet does.
insert into public.platform_staff (user_id) values (:'staff_id'::uuid);

update public.profiles set display_name = 'persona buscable p0g11' where user_id = :'member_id'::uuid;

-- join_public_community()/request_to_join() require a verified caller.
update public.users set email_verified_at = now()
  where id in (:'outsider1_id'::uuid, :'outsider2_id'::uuid);

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'community_id'::uuid, :'member_id'::uuid, 'casual_meetup', 'evento p0g11', now() + interval '2 days', 10, 'published')
returning id as event_id \gset

insert into public.reports (reporter_id, target_type, target_id, reason)
values (:'admin_id'::uuid, 'event', :'event_id'::uuid, 'spam')
returning id as report_id \gset

update public.communities set access_mode = 'public' where id = :'community2_id'::uuid;

-- 1-3: nobody who isn't staff can read platform_staff.
set local role anon;
select is((select count(*)::int from public.platform_staff), 0, 'anon reads no platform_staff rows');
reset role;

call test_helpers.authenticate_as(:'member_id'::uuid);
select is((select count(*)::int from public.platform_staff), 0, 'a plain member reads no platform_staff rows');
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'admin_id'::uuid);
select is((select count(*)::int from public.platform_staff), 0, 'a community admin who is not platform staff reads no platform_staff rows');
call test_helpers.clear_authentication();

-- 4: staff reads the roster.
call test_helpers.authenticate_as(:'staff_id'::uuid);
select is((select count(*)::int from public.platform_staff), 1, 'platform staff can read the platform_staff table');
call test_helpers.clear_authentication();

-- 5-6: nobody who isn't staff can read the audit log (empty so far either way, but RLS must still deny it).
call test_helpers.authenticate_as(:'member_id'::uuid);
select is((select count(*)::int from public.platform_staff_audit_log), 0, 'a plain member reads no audit log rows');
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'staff_id'::uuid);
select is((select count(*)::int from public.platform_staff_audit_log), 0, 'the audit log starts empty, even for staff');
call test_helpers.clear_authentication();

-- 7-10: every admin_* function denies anon and non-staff callers.
set local role anon;
select throws_ok(
  $$select * from public.admin_list_communities()$$,
  'permission denied for function admin_list_communities',
  'anon cannot call admin_list_communities (no EXECUTE grant)'
);
reset role;

call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  $$select public.admin_suspend_user('00000000-0000-0000-0000-000000000000'::uuid, 'motivo')$$,
  'esto es solo para el equipo de barrio',
  'a plain member cannot call admin_suspend_user'
);
select throws_ok(
  $$select * from public.admin_search_users('persona')$$,
  'esto es solo para el equipo de barrio',
  'a plain member cannot call admin_search_users'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'admin_id'::uuid);
select throws_ok(
  format($sql$select public.admin_suspend_community(%L, 'motivo')$sql$, :'community_id'::uuid),
  'esto es solo para el equipo de barrio',
  'a community admin who is not platform staff cannot call admin_suspend_community'
);
call test_helpers.clear_authentication();

-- 11-15: staff reads, with the right shape.
call test_helpers.authenticate_as(:'staff_id'::uuid);

select is(
  (select member_count from public.admin_list_communities() where community_id = :'community_id'::uuid),
  2,
  'admin_list_communities counts both fixture members'
);

select is(
  (select plans_this_week from public.admin_list_communities() where community_id = :'community_id'::uuid),
  1,
  'admin_list_communities counts the published plan starting within 7 days'
);

select is(
  (select open_reports from public.admin_list_communities() where community_id = :'community_id'::uuid),
  1,
  'admin_list_communities counts the one open report'
);

select is(
  (select community_slug from public.admin_list_open_reports() where report_id = :'report_id'::uuid),
  'faro-test-p0g11-a',
  'admin_list_open_reports links the report back to its community'
);

select is(
  (select count(*)::int from public.admin_search_users('persona buscable p0g11')),
  1,
  'staff can search for a member by display name'
);

-- 16-23: suspend/unsuspend a user, with audit rows and reason enforcement.
select throws_ok(
  format($sql$select public.admin_suspend_user(%L, '')$sql$, :'member_id'::uuid),
  'hace falta un motivo',
  'suspending a user with a blank reason is rejected'
);

select throws_ok(
  format($sql$select public.admin_suspend_user(%L, 'motivo')$sql$, :'staff_id'::uuid),
  'no podés suspenderte a vos mismo',
  'staff cannot suspend themselves'
);

select public.admin_suspend_user(:'member_id'::uuid, 'reportes repetidos de otros miembros');

-- users.platform_suspended_at itself is only readable via "select own row"
-- RLS (staff reads everyone's state through admin_list_communities() and
-- the audit log, never the raw table) - check the actual column with the
-- unrestricted test connection, then resume as staff.
call test_helpers.clear_authentication();
select isnt(
  (select platform_suspended_at from public.users where id = :'member_id'::uuid),
  null,
  'admin_suspend_user sets platform_suspended_at'
);
call test_helpers.authenticate_as(:'staff_id'::uuid);

select is(
  (select reason from public.platform_staff_audit_log where action = 'suspend_user' and target_user_id = :'member_id'::uuid),
  'reportes repetidos de otros miembros',
  'the audit row records the exact reason given'
);

select is(
  (select actor_id from public.platform_staff_audit_log where action = 'suspend_user' and target_user_id = :'member_id'::uuid),
  :'staff_id'::uuid,
  'the audit row records the acting staff member'
);

-- A platform-suspended member is immediately denied everywhere is_member_of
-- and manages_event are checked - no new session, no sign-out needed.
select is(public.is_member_of(:'community_id'::uuid, :'member_id'::uuid), false, 'is_member_of denies a platform-suspended member');
select is(public.manages_event(:'event_id'::uuid, :'member_id'::uuid), false, 'manages_event denies a platform-suspended host');

select throws_ok(
  format($sql$select public.admin_suspend_user(%L, 'motivo')$sql$, :'member_id'::uuid),
  'esa persona ya está suspendida',
  'suspending an already-suspended user is rejected'
);

select throws_ok(
  format($sql$select public.admin_unsuspend_user(%L, '')$sql$, :'member_id'::uuid),
  'hace falta un motivo',
  'unsuspending with a blank reason is rejected'
);

select public.admin_unsuspend_user(:'member_id'::uuid, 'se resolvió el reclamo');

call test_helpers.clear_authentication();
select is(
  (select platform_suspended_at from public.users where id = :'member_id'::uuid),
  null,
  'admin_unsuspend_user clears platform_suspended_at'
);
call test_helpers.authenticate_as(:'staff_id'::uuid);

select is(
  (select reason from public.platform_staff_audit_log where action = 'unsuspend_user' and target_user_id = :'member_id'::uuid),
  'se resolvió el reclamo',
  'the unsuspend audit row records the exact reason given'
);

select is(public.is_member_of(:'community_id'::uuid, :'member_id'::uuid), true, 'is_member_of allows the member again once unsuspended');

select throws_ok(
  format($sql$select public.admin_unsuspend_user(%L, 'motivo')$sql$, :'member_id'::uuid),
  'esa persona no está suspendida',
  'unsuspending a user who is not suspended is rejected'
);

-- A platform-suspended community admin loses is_organizer_or_admin too.
select public.admin_suspend_user(:'admin_id'::uuid, 'motivo de prueba');
select is(public.is_organizer_or_admin(:'community_id'::uuid, :'admin_id'::uuid), false, 'is_organizer_or_admin denies a platform-suspended admin');

-- 24-32: suspend/unsuspend a community, with audit rows, reason enforcement
-- and the "hidden from everyone except staff" discovery paths.
select throws_ok(
  format($sql$select public.admin_suspend_community(%L, '')$sql$, :'community2_id'::uuid),
  'hace falta un motivo',
  'suspending a community with a blank reason is rejected'
);

select throws_ok(
  $$select public.admin_suspend_community('00000000-0000-0000-0000-000000000000'::uuid, 'motivo')$$,
  'no encontramos esa comunidad',
  'suspending a community that does not exist is rejected'
);

call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'outsider1_id'::uuid);
select is(
  (select outcome from public.join_public_community('faro-test-p0g11-b')),
  'joined',
  'a non-member can join the public, not-yet-suspended community2'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'staff_id'::uuid);
select public.admin_suspend_community(:'community2_id'::uuid, 'contenido inapropiado reiterado');

select is(
  (select reason from public.platform_staff_audit_log where action = 'suspend_community' and target_community_id = :'community2_id'::uuid),
  'contenido inapropiado reiterado',
  'the community-suspend audit row records the exact reason given'
);

select throws_ok(
  format($sql$select public.admin_suspend_community(%L, 'motivo')$sql$, :'community2_id'::uuid),
  'esa comunidad ya está suspendida',
  'suspending an already-suspended community is rejected'
);
call test_helpers.clear_authentication();

-- Hidden from a non-member non-staff caller once suspended.
call test_helpers.authenticate_as(:'outsider2_id'::uuid);
select is(
  (select count(*)::int from public.get_community_landing('faro-test-p0g11-b')),
  0,
  'a suspended community has no landing for a non-member'
);
select is(
  (select outcome from public.join_public_community('faro-test-p0g11-b')),
  'suspended',
  'join_public_community refuses a suspended community'
);
call test_helpers.clear_authentication();

update public.communities set access_mode = 'request' where id = :'community2_id'::uuid;
call test_helpers.authenticate_as(:'outsider2_id'::uuid);
select is(
  public.request_to_join('faro-test-p0g11-b'),
  'not_found',
  'request_to_join treats a suspended community as not found'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'staff_id'::uuid);
select throws_ok(
  format($sql$select public.admin_unsuspend_community(%L, '')$sql$, :'community2_id'::uuid),
  'hace falta un motivo',
  'unsuspending a community with a blank reason is rejected'
);

select public.admin_unsuspend_community(:'community2_id'::uuid, 'se levantó la suspensión');

-- communities.suspended_at is only readable via the member-scoped RLS
-- policy, and staff is not a member of community2 - check the actual
-- column with the unrestricted test connection, same as the user checks above.
call test_helpers.clear_authentication();
select is(
  (select suspended_at from public.communities where id = :'community2_id'::uuid),
  null,
  'admin_unsuspend_community clears suspended_at'
);
call test_helpers.authenticate_as(:'staff_id'::uuid);

select is(
  (select reason from public.platform_staff_audit_log where action = 'unsuspend_community' and target_community_id = :'community2_id'::uuid),
  'se levantó la suspensión',
  'the community-unsuspend audit row records the exact reason given'
);

select throws_ok(
  format($sql$select public.admin_unsuspend_community(%L, 'motivo')$sql$, :'community2_id'::uuid),
  'esa comunidad no está suspendida',
  'unsuspending a community that is not suspended is rejected'
);

-- Exactly one audit row per action above (no accidental double-logging).
select is(
  (select count(*)::int from public.platform_staff_audit_log where action = 'suspend_user' and target_user_id = :'member_id'::uuid),
  1,
  'exactly one suspend_user audit row for the member'
);

select is(
  (select count(*)::int from public.platform_staff_audit_log where action = 'suspend_community' and target_community_id = :'community2_id'::uuid),
  1,
  'exactly one suspend_community audit row for community2'
);

select * from finish();
rollback;
