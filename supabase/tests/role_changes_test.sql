-- Ticket 005 acceptance: change_member_role() permission matrix, last-admin
-- protection, required reason, logging and its RLS.
begin;
select plan(21);

select test_helpers.create_community('faro-test') as faro_id \gset
select test_helpers.create_community('otra') as otra_id \gset

select test_helpers.create_user('admin1') as admin1_id \gset
select test_helpers.create_user('admin2') as admin2_id \gset
select test_helpers.create_user('org1') as org1_id \gset
select test_helpers.create_user('host1') as host1_id \gset
select test_helpers.create_user('member1') as member1_id \gset
select test_helpers.create_user('outsider') as outsider_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'admin1_id'::uuid, 'admin');
select test_helpers.add_membership(:'faro_id'::uuid, :'admin2_id'::uuid, 'admin');
select test_helpers.add_membership(:'faro_id'::uuid, :'org1_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'host1_id'::uuid, 'trusted_host');
select test_helpers.add_membership(:'faro_id'::uuid, :'member1_id'::uuid, 'member');
select test_helpers.add_membership(:'otra_id'::uuid, :'outsider_id'::uuid, 'admin');

-- members and trusted hosts cannot change anyone's role.
call test_helpers.authenticate_as(:'member1_id'::uuid);
select throws_ok(
  format($sql$select public.change_member_role(%L, %L, 'trusted_host', 'porque si')$sql$, :'faro_id'::uuid, :'host1_id'::uuid),
  'only organizers and admins can change roles',
  'a member cannot change anyone''s role'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host1_id'::uuid);
select throws_ok(
  format($sql$select public.change_member_role(%L, %L, 'organizer', 'porque si')$sql$, :'faro_id'::uuid, :'member1_id'::uuid),
  'only organizers and admins can change roles',
  'a trusted host cannot change anyone''s role'
);
call test_helpers.clear_authentication();

-- a reason is required.
call test_helpers.authenticate_as(:'org1_id'::uuid);
select throws_ok(
  format($sql$select public.change_member_role(%L, %L, 'trusted_host', '')$sql$, :'faro_id'::uuid, :'member1_id'::uuid),
  'a reason is required to change a member role',
  'an empty reason is rejected'
);
select throws_ok(
  format($sql$select public.change_member_role(%L, %L, 'trusted_host', '   ')$sql$, :'faro_id'::uuid, :'member1_id'::uuid),
  'a reason is required to change a member role',
  'a whitespace-only reason is rejected'
);
call test_helpers.clear_authentication();

-- organizers manage roles below admin, cannot touch an admin, cannot
-- promote anyone to admin, and nobody can change their own role.
call test_helpers.authenticate_as(:'org1_id'::uuid);

select is(
  (select role::text from public.change_member_role(:'faro_id'::uuid, :'member1_id'::uuid, 'trusted_host', 'buen laburo organizando')),
  'trusted_host',
  'an organizer can promote a member to trusted host'
);

select is(
  (select role::text from public.memberships where community_id = :'faro_id'::uuid and user_id = :'member1_id'::uuid),
  'trusted_host',
  'the membership row reflects the new role'
);

select throws_ok(
  format($sql$select public.change_member_role(%L, %L, 'organizer', 'porque si')$sql$, :'faro_id'::uuid, :'admin1_id'::uuid),
  'not allowed to change a member with this role',
  'an organizer cannot change an admin''s role'
);

select throws_ok(
  format($sql$select public.change_member_role(%L, %L, 'admin', 'porque si')$sql$, :'faro_id'::uuid, :'member1_id'::uuid),
  'not allowed to set this role',
  'an organizer cannot promote anyone to admin'
);

select throws_ok(
  format($sql$select public.change_member_role(%L, %L, 'admin', 'porque si')$sql$, :'faro_id'::uuid, :'org1_id'::uuid),
  'cannot change your own role',
  'an organizer cannot change their own role'
);

call test_helpers.clear_authentication();

-- an admin can promote and demote below admin, including another admin,
-- and can grant the admin role itself.
call test_helpers.authenticate_as(:'admin1_id'::uuid);

select is(
  (select role::text from public.change_member_role(:'faro_id'::uuid, :'admin2_id'::uuid, 'organizer', 'reestructurando el equipo')),
  'organizer',
  'an admin can demote another admin'
);

select is(
  (select role::text from public.change_member_role(:'faro_id'::uuid, :'host1_id'::uuid, 'admin', 'nuevo admin de confianza')),
  'admin',
  'only an admin can grant the admin role, and can'
);

select throws_ok(
  format($sql$select public.change_member_role(%L, %L, 'organizer', 'porque si')$sql$, :'faro_id'::uuid, :'admin1_id'::uuid),
  'cannot change your own role',
  'an admin cannot change their own role either'
);

call test_helpers.clear_authentication();

-- cross-community isolation: an admin of "otra" cannot change a role in "faro".
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format($sql$select public.change_member_role(%L, %L, 'organizer', 'porque si')$sql$, :'faro_id'::uuid, :'org1_id'::uuid),
  'only organizers and admins can change roles',
  'an admin of a different community cannot change a role in faro'
);
call test_helpers.clear_authentication();

-- target not in the community.
call test_helpers.authenticate_as(:'admin1_id'::uuid);
select throws_ok(
  format($sql$select public.change_member_role(%L, %L, 'organizer', 'porque si')$sql$, :'faro_id'::uuid, :'outsider_id'::uuid),
  'target member not found in this community',
  'cannot change the role of someone who is not a member of the community'
);
call test_helpers.clear_authentication();

-- is_last_admin(): the direct, independently testable form of the last
-- admin rule (see the comment on it in the migration for why
-- change_member_role() itself can't reach that branch while the
-- self-change and organizer-cannot-touch-admin rules both hold). Uses its
-- own community so the role changes above (which left faro with two
-- admins) don't affect it.
select test_helpers.create_community('solo-admin') as solo_id \gset
select test_helpers.create_user('solo-admin-user') as solo_admin_id \gset
select test_helpers.add_membership(:'solo_id'::uuid, :'solo_admin_id'::uuid, 'admin');

select is(public.is_last_admin(:'solo_id'::uuid, :'solo_admin_id'::uuid), true, 'the sole admin of a community is its last admin');
select is(public.is_last_admin(:'faro_id'::uuid, :'member1_id'::uuid), false, 'a non-admin member is never the last admin');

select test_helpers.create_user('solo-admin-user-2') as solo_admin2_id \gset
select test_helpers.add_membership(:'solo_id'::uuid, :'solo_admin2_id'::uuid, 'admin');

select is(public.is_last_admin(:'solo_id'::uuid, :'solo_admin_id'::uuid), false, 'with two admins, neither is the last admin');

-- role_changes: visible to organizers/admins, not to a plain member.
call test_helpers.authenticate_as(:'admin1_id'::uuid);
select ok(
  (select count(*) from public.role_changes where community_id = :'faro_id'::uuid) >= 3,
  'an admin can read the role_changes log for their community'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'member1_id'::uuid);
select is(
  (select count(*)::int from public.role_changes where community_id = :'faro_id'::uuid),
  0,
  'a non-manager member cannot read the role_changes log'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is(
  (select count(*)::int from public.role_changes where community_id = :'faro_id'::uuid),
  0,
  'an admin of a different community cannot read faro''s role_changes log'
);
call test_helpers.clear_authentication();

-- no direct writes to role_changes from a client role.
call test_helpers.authenticate_as(:'admin1_id'::uuid);
select throws_ok(
  format(
    $sql$insert into public.role_changes (community_id, target_user_id, actor_user_id, old_role, new_role, reason)
         values (%L, %L, %L, 'member', 'organizer', 'intento directo')$sql$,
    :'faro_id'::uuid, :'host1_id'::uuid, :'admin1_id'::uuid
  ),
  'new row violates row-level security policy for table "role_changes"',
  'an admin cannot insert into role_changes directly, only through change_member_role()'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
