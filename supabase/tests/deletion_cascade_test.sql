-- P0 gap: a hard delete goes through for an account with history. Fixture
-- slug 'faro-test-201'. Deletes the auth user the way the hard-delete job's
-- last step does (supabase.auth.admin.deleteUser), and checks that every
-- audit and history row survives with the reference nulled.
begin;
select plan(27);

select test_helpers.create_community('faro-test-201') as c_id \gset
select test_helpers.create_user('dcasc-admin') as admin_id \gset
select test_helpers.create_user('dcasc-ghost') as ghost_id \gset
select test_helpers.create_user('dcasc-guest') as guest_id \gset

select test_helpers.add_membership(:'c_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'c_id'::uuid, :'ghost_id'::uuid, 'organizer');
select test_helpers.add_membership(:'c_id'::uuid, :'guest_id'::uuid, 'member');

-- The ghost's history ---------------------------------------------------------

update public.communities set created_by = :'ghost_id'::uuid where id = :'c_id'::uuid;

insert into public.invites (community_id, created_by, code)
values (:'c_id'::uuid, :'ghost_id'::uuid, 'faro-test-201-code') returning id as invite_id \gset

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'c_id'::uuid, :'admin_id'::uuid, 'casual_meetup', 'plan con historial', now() + interval '2 days', 10, 'published')
returning id as event_id \gset

insert into public.approvals (event_id, status, decided_by)
values (:'event_id'::uuid, 'approved', :'ghost_id'::uuid) returning id as approval_id \gset

insert into public.join_requests (community_id, user_id, status, decided_by)
values (:'c_id'::uuid, :'guest_id'::uuid, 'approved', :'ghost_id'::uuid) returning id as join_request_id \gset

insert into public.role_changes (community_id, target_user_id, actor_user_id, old_role, new_role, reason)
values (:'c_id'::uuid, :'guest_id'::uuid, :'ghost_id'::uuid, 'member', 'trusted_host', 'ghost promoted the guest') returning id as rc_by_ghost_id \gset
insert into public.role_changes (community_id, target_user_id, actor_user_id, old_role, new_role, reason)
values (:'c_id'::uuid, :'ghost_id'::uuid, :'admin_id'::uuid, 'member', 'organizer', 'the admin promoted the ghost') returning id as rc_of_ghost_id \gset

insert into public.community_removals (community_id, user_id, removed_by, reason)
values (:'c_id'::uuid, :'guest_id'::uuid, :'ghost_id'::uuid, 'removed by the ghost') returning id as removal_id \gset

insert into public.panel_audit_log (community_id, actor_id, target_user_id, action)
values (:'c_id'::uuid, :'ghost_id'::uuid, :'guest_id'::uuid, 'member_suspend') returning id as panel_by_ghost_id \gset
insert into public.panel_audit_log (community_id, actor_id, target_user_id, action)
values (:'c_id'::uuid, :'admin_id'::uuid, :'ghost_id'::uuid, 'member_suspend') returning id as panel_of_ghost_id \gset

insert into public.platform_staff_audit_log (actor_id, target_user_id, action, reason)
values (:'ghost_id'::uuid, :'guest_id'::uuid, 'suspend_user', 'staff action by the ghost') returning id as staff_by_ghost_id \gset
insert into public.platform_staff_audit_log (actor_id, target_user_id, action, reason)
values (:'admin_id'::uuid, :'ghost_id'::uuid, 'suspend_user', 'staff action on the ghost') returning id as staff_of_ghost_id \gset

insert into public.reports (reporter_id, target_type, target_id, reason, resolved_by, status)
values (:'ghost_id'::uuid, 'event', :'event_id'::uuid, 'spam', :'ghost_id'::uuid, 'resuelto') returning id as report_id \gset

insert into public.rsvps (event_id, user_id, status, checked_in_at, check_in_method, checked_in_by)
values (:'event_id'::uuid, :'guest_id'::uuid, 'going', now(), 'manual', :'ghost_id'::uuid) returning id as rsvp_id \gset

insert into public.rsvp_no_shows (rsvp_id, source, marked_by, cleared_at, cleared_by)
values (:'rsvp_id'::uuid, 'host', :'ghost_id'::uuid, now(), :'ghost_id'::uuid);

insert into public.waves (community_id, name, cohort_tag, size, created_by)
values (:'c_id'::uuid, 'ola de prueba', 'dcasc', 5, :'ghost_id'::uuid) returning id as wave_id \gset

-- The delete ----------------------------------------------------------------

select lives_ok(
  format('delete from auth.users where id = %L', :'ghost_id'),
  'hard-deleting an account that created invites, decided approvals, changed roles, filed reports, checked people in and led waves goes through'
);

select is((select count(*)::int from public.users where id = :'ghost_id'::uuid), 0, 'the public user row is gone');
select is((select count(*)::int from public.memberships where user_id = :'ghost_id'::uuid), 0, 'their membership went with them');

-- Everything else stays, anonymized --------------------------------------------------

select is((select created_by from public.communities where id = :'c_id'::uuid), null, 'community kept, created_by nulled');
select is((select count(*)::int from public.invites where id = :'invite_id'::uuid and created_by is null), 1, 'invite kept, created_by nulled');
select is((select count(*)::int from public.approvals where id = :'approval_id'::uuid and decided_by is null and status = 'approved'), 1, 'approval kept with its status, decided_by nulled');
select is((select count(*)::int from public.join_requests where id = :'join_request_id'::uuid and decided_by is null and status = 'approved'), 1, 'join request kept, decided_by nulled');

select is((select count(*)::int from public.role_changes where id = :'rc_by_ghost_id'::uuid and actor_user_id is null and not automatic and reason = 'ghost promoted the guest'), 1, 'role change made by the ghost kept, actor nulled, reason intact');
select is((select count(*)::int from public.role_changes where id = :'rc_of_ghost_id'::uuid and target_user_id is null and new_role = 'organizer'), 1, 'role change about the ghost kept, target nulled');

select is((select count(*)::int from public.community_removals where id = :'removal_id'::uuid and removed_by is null and reason = 'removed by the ghost'), 1, 'removal record kept, removed_by nulled');

select is((select count(*)::int from public.panel_audit_log where id = :'panel_by_ghost_id'::uuid and actor_id is null and target_user_id is not null), 1, 'panel audit row by the ghost kept, actor nulled');
select is((select count(*)::int from public.panel_audit_log where id = :'panel_of_ghost_id'::uuid and actor_id is not null and target_user_id is null), 1, 'panel audit row about the ghost kept, target nulled');

select is((select count(*)::int from public.platform_staff_audit_log where id = :'staff_by_ghost_id'::uuid and actor_id is null and reason = 'staff action by the ghost'), 1, 'platform audit row by the ghost kept, actor nulled, reason intact');
select is((select count(*)::int from public.platform_staff_audit_log where id = :'staff_of_ghost_id'::uuid and target_user_id is null), 1, 'platform audit row about the ghost kept, target nulled');

select is((select count(*)::int from public.reports where id = :'report_id'::uuid and reporter_id is null and resolved_by is null and reason = 'spam'), 1, 'report kept (safety record), reporter and resolver nulled');

select is((select count(*)::int from public.rsvps where id = :'rsvp_id'::uuid and checked_in_by is null and checked_in_at is not null), 1, 'rsvp kept, check-in time kept, checked_in_by nulled');
select is((select count(*)::int from public.rsvp_no_shows where rsvp_id = :'rsvp_id'::uuid and marked_by is null and cleared_by is null and source = 'host'), 1, 'no-show record kept, marked_by and cleared_by nulled');

select is((select count(*)::int from public.waves where id = :'wave_id'::uuid and created_by is null), 1, 'wave kept, created_by nulled');

-- The relaxed CHECKs still guard what they were for ------------------------------

select throws_ok(
  format('insert into public.role_changes (community_id, target_user_id, actor_user_id, old_role, new_role, reason, automatic) values (%L, %L, %L, %L, %L, %L, true)', :'c_id', :'guest_id', :'admin_id', 'member', 'trusted_host', 'x'),
  '23514', null, 'an automatic role change still cannot name an actor'
);
select lives_ok(
  format('insert into public.role_changes (community_id, target_user_id, actor_user_id, old_role, new_role, reason, automatic) values (%L, %L, null, %L, %L, %L, true)', :'c_id', :'guest_id', 'member', 'trusted_host', 'auto'),
  'an automatic role change with no actor is fine'
);
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'admin_id'::uuid, 'going') returning id as rsvp2_id \gset
select throws_ok(
  format('insert into public.rsvp_no_shows (rsvp_id, source, marked_by) values (%L, %L, %L)', :'rsvp2_id', 'auto', :'admin_id'),
  '23514', null, 'an automatic no-show still cannot name who marked it'
);

-- The remaining constraints are all SET NULL ------------------------------------------

select is(
  (select count(*)::int
   from pg_constraint c
   join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
   where c.contype = 'f'
     and c.confrelid = 'public.users'::regclass
     and c.connamespace = 'public'::regnamespace
     and c.confdeltype in ('a', 'r')),
  0,
  'no foreign key into public.users is left with NO ACTION or RESTRICT'
);

select is(
  (select count(*)::int
   from pg_constraint c
   join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
   where c.contype = 'f'
     and c.confrelid = 'public.users'::regclass
     and c.connamespace = 'public'::regnamespace
     and c.confdeltype = 'n'
     and a.attnotnull),
  0,
  'every SET NULL foreign key into public.users is on a nullable column'
);

-- A second delete of the same (already gone) user is a no-op -------------------------------

select lives_ok(format('delete from auth.users where id = %L', :'ghost_id'), 'deleting again is a no-op');

-- Hosts and attendees from P0G-11 still behave -----------------------------------------------

select lives_ok(format('delete from auth.users where id = %L', :'admin_id'), 'the admin (event host, audit target) can be deleted too');
select is((select host_id from public.events where id = :'event_id'::uuid), null, 'hosted event kept, host_id nulled');
select is((select count(*)::int from public.role_changes where id = :'rc_of_ghost_id'::uuid), 1, 'history rows still there after both accounts are gone');

select * from finish();
rollback;
