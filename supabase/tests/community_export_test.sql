-- P0 gap (3.5 action matrix, "export data: Admin: Full community export").
-- get_community_export_members/attendance/feedback(): admin-only (not
-- organizers), cross-community isolation, and feedback stays anonymous to
-- the host (ticket 009's rule - no author column at all). Fixture slugs
-- 'faro-test-p0g12' and 'faro-test-p0g12-b'.
begin;
select plan(23);

select is(has_function_privilege('anon', 'public.get_community_export_members(uuid)', 'execute'), false, 'anon cannot execute get_community_export_members');
select is(has_function_privilege('authenticated', 'public.get_community_export_members(uuid)', 'execute'), true, 'authenticated can execute get_community_export_members (checks admin inside)');
select is(has_function_privilege('anon', 'public.get_community_export_attendance(uuid)', 'execute'), false, 'anon cannot execute get_community_export_attendance');
select is(has_function_privilege('authenticated', 'public.get_community_export_attendance(uuid)', 'execute'), true, 'authenticated can execute get_community_export_attendance (checks admin inside)');
select is(has_function_privilege('anon', 'public.get_community_export_feedback(uuid)', 'execute'), false, 'anon cannot execute get_community_export_feedback');
select is(has_function_privilege('authenticated', 'public.get_community_export_feedback(uuid)', 'execute'), true, 'authenticated can execute get_community_export_feedback (checks admin inside)');

-- The feedback export's return type has no author column at all - not
-- user_id, not display_name - so there is nothing for the route to leak
-- even by mistake.
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'get_community_export_feedback'
     and exists (
       select 1 from unnest(p.proargnames) a where a in ('user_id', 'display_name', 'author', 'author_name')
     )),
  0,
  'the feedback export never names a column that could identify the author'
);

select test_helpers.create_community('faro-test-p0g12') as faro_id \gset
select test_helpers.create_community('faro-test-p0g12-b') as faro_b_id \gset

select test_helpers.create_user('exp-admin') as admin_id \gset
select test_helpers.create_user('exp-org') as org_id \gset
select test_helpers.create_user('exp-member') as member_id \gset
select test_helpers.create_user('exp-suspended') as suspended_id \gset
select test_helpers.create_user('exp-removed') as removed_id \gset
select test_helpers.create_user('exp-adminb') as adminb_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'faro_id'::uuid, :'org_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'suspended_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'removed_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_b_id'::uuid, :'adminb_id'::uuid, 'admin');

select email::text from auth.users where id = :'member_id'::uuid \gset member_
update public.profiles set display_name = 'Mora Miembro' where user_id = :'member_id'::uuid;
update public.memberships set suspended_until = now() + interval '7 days' where community_id = :'faro_id'::uuid and user_id = :'suspended_id'::uuid;

call test_helpers.authenticate_as(:'admin_id'::uuid);
select public.remove_member(:'faro_id'::uuid, :'removed_id'::uuid, 'no cumplió las reglas');
call test_helpers.clear_authentication();

insert into public.events (community_id, host_id, type, title, start_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'admin_id'::uuid, 'casual_meetup', 'asado de prueba', now() + interval '3 days', 10, 'published', 'in_person', 'club')
returning id as event_id \gset

insert into public.rsvps (event_id, user_id, status, checked_in_at, checked_in_by, check_in_method)
values (:'event_id'::uuid, :'member_id'::uuid, 'going', now(), :'admin_id'::uuid, 'manual');

insert into public.feedback (event_id, user_id, rating, comment)
values (:'event_id'::uuid, :'member_id'::uuid, 5, 'buena onda');

-- Nobody but an admin of this exact community may call any of the three -
-- not a plain member, not an organizer (same rule as canEditSettings),
-- not an admin of a different community, not a signed-out caller.
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(format($sql$select * from public.get_community_export_members(%L)$sql$, :'faro_id'::uuid), 'la exportación de la comunidad es solo para admins', 'a plain member cannot export the members list');
select throws_ok(format($sql$select * from public.get_community_export_attendance(%L)$sql$, :'faro_id'::uuid), 'la exportación de la comunidad es solo para admins', 'a plain member cannot export attendance');
select throws_ok(format($sql$select * from public.get_community_export_feedback(%L)$sql$, :'faro_id'::uuid), 'la exportación de la comunidad es solo para admins', 'a plain member cannot export feedback');
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'org_id'::uuid);
select throws_ok(format($sql$select * from public.get_community_export_members(%L)$sql$, :'faro_id'::uuid), 'la exportación de la comunidad es solo para admins', 'an organizer cannot export the members list either');
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'adminb_id'::uuid);
select throws_ok(format($sql$select * from public.get_community_export_members(%L)$sql$, :'faro_id'::uuid), 'la exportación de la comunidad es solo para admins', 'an admin of a different community cannot export this one');
call test_helpers.clear_authentication();

select throws_ok(format($sql$select * from public.get_community_export_members(%L)$sql$, :'faro_id'::uuid), 'la exportación de la comunidad es solo para admins', 'a signed-out caller cannot export anything');

-- The admin can, and sees the real email (only reachable through this
-- security-definer path, never over a plain select on auth.users).
call test_helpers.authenticate_as(:'admin_id'::uuid);
select is(
  (select email from public.get_community_export_members(:'faro_id'::uuid) where user_id = :'member_id'::uuid),
  :'member_email',
  'the admin sees the real email address'
);
select is(
  (select display_name from public.get_community_export_members(:'faro_id'::uuid) where user_id = :'member_id'::uuid),
  'Mora Miembro',
  'and the display name'
);
select is(
  (select status from public.get_community_export_members(:'faro_id'::uuid) where user_id = :'suspended_id'::uuid),
  'suspendido',
  'a suspended member is marked suspendido'
);
select is(
  (select status from public.get_community_export_members(:'faro_id'::uuid) where user_id = :'removed_id'::uuid),
  'removido',
  'a removed member still shows up, marked removido'
);
select is(
  (select role from public.get_community_export_members(:'faro_id'::uuid) where user_id = :'removed_id'::uuid),
  null,
  'a removed member has no current role'
);
select is(
  (select count(*)::int from public.get_community_export_members(:'faro_id'::uuid)),
  5,
  'every current and removed person is listed once'
);

select is(
  (select rsvp_status from public.get_community_export_attendance(:'faro_id'::uuid) where display_name = 'Mora Miembro'),
  'going',
  'attendance lists the rsvp status'
);
select is(
  (select checked_in from public.get_community_export_attendance(:'faro_id'::uuid) where display_name = 'Mora Miembro'),
  true,
  'and whether they checked in'
);

select is(
  (select rating from public.get_community_export_feedback(:'faro_id'::uuid) limit 1),
  5,
  'feedback export has the rating'
);
select is(
  (select comment from public.get_community_export_feedback(:'faro_id'::uuid) limit 1),
  'buena onda',
  'and the comment, with no author column to join to'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
