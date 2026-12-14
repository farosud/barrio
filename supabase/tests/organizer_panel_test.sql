-- Ticket 023: organizer and admin panels.
--
-- Covers: panel access (organizers and admins only), the reports queue and
-- who may see/handle which report (admin-only reports about organizers and
-- admins, never your own), the report status audit trail, trusted report
-- routing (community_id cannot be forged), role rules (existing
-- change_member_role: organizers manage roles below admin, only admins touch
-- admin, nobody changes their own role so the last admin cannot demote
-- themself), suspension (who, how long, effects on membership, RSVPs and
-- powers, expiry, lifting), removal (admins only, effects, no rejoin until
-- reinstated), community settings (admins only, audited with a diff) and
-- privacy of the audit log. Unique slugs 'faro-test-023' and 'faro-test-023-b'.
begin;
select plan(120);

select test_helpers.create_community('faro-test-023') as faro_id \gset
select test_helpers.create_community('faro-test-023-b') as faro_b_id \gset

select test_helpers.create_user('pnadmin1_023') as admin1_id \gset
select test_helpers.create_user('pnadmin2_023') as admin2_id \gset
select test_helpers.create_user('pnorg1_023') as org1_id \gset
select test_helpers.create_user('pnorg2_023') as org2_id \gset
select test_helpers.create_user('pnhost_023') as host_id \gset
select test_helpers.create_user('pnm1_023') as m1_id \gset
select test_helpers.create_user('pnm2_023') as m2_id \gset
select test_helpers.create_user('pnm3_023') as m3_id \gset
select test_helpers.create_user('pnwaiter_023') as waiter_id \gset
select test_helpers.create_user('pnreporter_023') as reporter_id \gset
select test_helpers.create_user('pnadminb_023') as adminb_id \gset
select test_helpers.create_user('pnorgb_023') as orgb_id \gset
select test_helpers.create_user('pnmemberb_023') as memberb_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'admin1_id'::uuid, 'admin');
select test_helpers.add_membership(:'faro_id'::uuid, :'admin2_id'::uuid, 'admin');
select test_helpers.add_membership(:'faro_id'::uuid, :'org1_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'org2_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'trusted_host');
select test_helpers.add_membership(:'faro_id'::uuid, :'m1_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'m2_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'m3_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'waiter_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'reporter_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_b_id'::uuid, :'adminb_id'::uuid, 'admin');
select test_helpers.add_membership(:'faro_b_id'::uuid, :'orgb_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_b_id'::uuid, :'memberb_id'::uuid, 'member');

update public.profiles set display_name = 'Ada Admin' where user_id = :'admin1_id'::uuid;
update public.profiles set display_name = 'Olga Organizadora' where user_id = :'org1_id'::uuid;
update public.profiles set display_name = 'Mateo Miembro' where user_id = :'m1_id'::uuid;
update public.profiles set display_name = 'Marta Miembra' where user_id = :'m2_id'::uuid;
update public.profiles set display_name = 'Mario Miembro' where user_id = :'m3_id'::uuid;
update public.users set conduct_accepted_at = now() where id = :'m3_id'::uuid;

-- Plans: E1 is a small future plan hosted by the trusted host, with m2 going
-- and the waiter waiting. E2 is hosted by organizer 1 (reports about it are
-- admin-only). E3 is a future plan hosted by m3.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan chico', now() + interval '3 days', 1, 'published', 'in_person', 'club')
returning id as e1_id \gset
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'org1_id'::uuid, 'casual_meetup', 'plan de la organizadora', now() + interval '4 days', 10, 'published', 'in_person', 'club')
returning id as e2_id \gset
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'m3_id'::uuid, 'casual_meetup', 'plan de mario', now() + interval '5 days', 10, 'published', 'in_person', 'club')
returning id as e3_id \gset
insert into public.event_cohosts (event_id, user_id) values (:'e1_id'::uuid, :'m3_id'::uuid);

insert into public.rsvps (event_id, user_id, status) values (:'e1_id'::uuid, :'m2_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'e1_id'::uuid, :'waiter_id'::uuid, 'waitlist', 1);
insert into public.rsvps (event_id, user_id, status) values (:'e2_id'::uuid, :'m3_id'::uuid, 'going');

insert into public.invites (community_id, created_by, code) values (:'faro_id'::uuid, :'m3_id'::uuid, 'test023-by-mario');
insert into public.invites (community_id, created_by, code) values (:'faro_id'::uuid, :'admin1_id'::uuid, 'test023-by-admin');

-- Reports (community_id given by the fixture; the trigger is tested below).
insert into public.reports (reporter_id, target_type, target_id, community_id, reason) values (:'reporter_id'::uuid, 'user', :'m1_id'::uuid, :'faro_id'::uuid, 'harassment') returning id as rep_member_id \gset
insert into public.reports (reporter_id, target_type, target_id, community_id, reason) values (:'reporter_id'::uuid, 'user', :'admin1_id'::uuid, :'faro_id'::uuid, 'unsafe') returning id as rep_admin_id \gset
insert into public.reports (reporter_id, target_type, target_id, community_id, reason) values (:'m1_id'::uuid, 'user', :'org2_id'::uuid, :'faro_id'::uuid, 'spam') returning id as rep_org_id \gset
insert into public.reports (reporter_id, target_type, target_id, reason) values (:'reporter_id'::uuid, 'event', :'e2_id'::uuid, 'misleading_plan') returning id as rep_event_org_id \gset
insert into public.reports (reporter_id, target_type, target_id, reason) values (:'reporter_id'::uuid, 'event', :'e3_id'::uuid, 'other') returning id as rep_event_member_id \gset

-- Reports: the community is derived, not trusted.
select is((select community_id from public.reports where id = :'rep_event_member_id'::uuid), :'faro_id'::uuid, 'an event report takes the event''s own community');
insert into public.reports (reporter_id, target_type, target_id, community_id, reason)
values (:'reporter_id'::uuid, 'user', :'m1_id'::uuid, :'faro_b_id'::uuid, 'spam') returning id as rep_forged_id \gset
select is((select community_id from public.reports where id = :'rep_forged_id'::uuid), :'faro_id'::uuid, 'a forged community_id is replaced by the community the two people share');
insert into public.reports (reporter_id, target_type, target_id, community_id, reason)
values (:'reporter_id'::uuid, 'user', :'memberb_id'::uuid, :'faro_b_id'::uuid, 'spam') returning id as rep_nocommon_id \gset
select is((select community_id from public.reports where id = :'rep_nocommon_id'::uuid), null::uuid, 'a report with no community the two share is routed to no queue');

-- Panel access.
call test_helpers.authenticate_as(:'m1_id'::uuid);
select throws_ok(format($sql$select * from public.get_panel_members(%L)$sql$, :'faro_id'::uuid), 'el panel es solo para organizadores y admins', 'a plain member cannot open the members list');
select throws_ok(format($sql$select * from public.get_report_queue(%L)$sql$, :'faro_id'::uuid), 'el panel es solo para organizadores y admins', 'a plain member cannot open the reports queue');
select throws_ok(format($sql$select * from public.get_panel_counts(%L)$sql$, :'faro_id'::uuid), 'el panel es solo para organizadores y admins', 'a plain member cannot read the panel numbers');
select throws_ok(format($sql$select * from public.get_panel_history(%L)$sql$, :'faro_id'::uuid), 'el panel es solo para organizadores y admins', 'a plain member cannot read the history');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(format($sql$select * from public.get_panel_members(%L)$sql$, :'faro_id'::uuid), 'el panel es solo para organizadores y admins', 'a trusted host cannot open the members list');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'orgb_id'::uuid);
select throws_ok(format($sql$select * from public.get_panel_members(%L)$sql$, :'faro_id'::uuid), 'el panel es solo para organizadores y admins', 'an organizer of another community cannot open this community''s panel');
call test_helpers.clear_authentication();

-- Members list and search.
call test_helpers.authenticate_as(:'org1_id'::uuid);
select is((select count(*)::int from public.get_panel_members(:'faro_id'::uuid)), 10, 'an organizer sees all ten members');
select is((select count(*)::int from public.get_panel_members(:'faro_id'::uuid, 'marta')), 1, 'search by name matches case-insensitively');
select is((select user_id from public.get_panel_members(:'faro_id'::uuid, 'marta')), :'m2_id'::uuid, 'and finds the right person');
select is((select count(*)::int from public.get_panel_members(:'faro_id'::uuid, '%')), 0, 'a wildcard in the search is taken literally');
select is((select role::text from public.get_panel_members(:'faro_id'::uuid) limit 1), 'admin', 'admins are listed first');
select is(
  (select open_reports from public.get_panel_counts(:'faro_id'::uuid)),
  3,
  'the organizer''s open reports leave out admin-only ones, and the ones about themself'
);
call test_helpers.clear_authentication();

-- Reports queue visibility.
call test_helpers.authenticate_as(:'org1_id'::uuid);
select is(
  (select array_agg(report_id order by report_id) from public.get_report_queue(:'faro_id'::uuid)),
  (select array_agg(id order by id) from public.reports where id in (:'rep_member_id'::uuid, :'rep_event_member_id'::uuid, :'rep_forged_id'::uuid)),
  'an organizer sees reports about members and plans of members'
);
select is(
  (select count(*)::int from public.get_report_queue(:'faro_id'::uuid) where report_id in (:'rep_admin_id'::uuid, :'rep_org_id'::uuid, :'rep_event_org_id'::uuid)),
  0,
  'an organizer never sees reports about an organizer, an admin, or a plan hosted by one'
);
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'admin1_id'::uuid);
select is(
  (select count(*)::int from public.get_report_queue(:'faro_id'::uuid) where report_id = :'rep_admin_id'::uuid),
  0,
  'an admin does not see a report about themself'
);
select is(
  (select count(*)::int from public.get_report_queue(:'faro_id'::uuid) where report_id in (:'rep_org_id'::uuid, :'rep_event_org_id'::uuid) and admin_only),
  2,
  'an admin sees the admin-only reports, flagged'
);
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'admin2_id'::uuid);
select is(
  (select count(*)::int from public.get_report_queue(:'faro_id'::uuid) where report_id = :'rep_admin_id'::uuid),
  1,
  'another admin does see the report about admin 1'
);
call test_helpers.clear_authentication();

-- Report status: who, rules, audit.
call test_helpers.authenticate_as(:'reporter_id'::uuid);
select throws_ok(format($sql$select public.set_report_status(%L::uuid, 'en_revision')$sql$, :'rep_member_id'::uuid), 'no podés gestionar este reporte', 'the reporter cannot change the status');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'orgb_id'::uuid);
select throws_ok(format($sql$select public.set_report_status(%L::uuid, 'en_revision')$sql$, :'rep_member_id'::uuid), 'no podés gestionar este reporte', 'an organizer of another community cannot change the status');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'org1_id'::uuid);
select throws_ok(format($sql$select public.set_report_status(%L::uuid, 'recibido')$sql$, :'rep_member_id'::uuid), 'estado de reporte inválido', 'a report cannot be moved back to recibido');
select is((select status from public.set_report_status(:'rep_member_id'::uuid, 'en_revision')), 'en_revision', 'an organizer marks a report en revisión');
select throws_ok(format($sql$select public.set_report_status(%L::uuid, 'resuelto')$sql$, :'rep_member_id'::uuid), 'resolver un reporte requiere una nota', 'resolving needs a note');
select throws_ok(format($sql$select public.set_report_status(%L::uuid, 'resuelto', '   ')$sql$, :'rep_member_id'::uuid), 'resolver un reporte requiere una nota', 'a blank note does not count');
select is((select status from public.set_report_status(:'rep_member_id'::uuid, 'resuelto', 'hablamos con la persona')), 'resuelto', 'an organizer resolves a report with a note');
select is((select count(*)::int from public.set_report_status(:'rep_member_id'::uuid, 'resuelto', 'hablamos con la persona')), 1, 'resolving the same way twice is a no-op');
select throws_ok(format($sql$select public.set_report_status(%L::uuid, 'en_revision')$sql$, :'rep_org_id'::uuid), 'no podés gestionar este reporte', 'an organizer cannot handle a report about an organizer');
select throws_ok(format($sql$select public.set_report_status(%L::uuid, 'en_revision')$sql$, :'rep_event_org_id'::uuid), 'no podés gestionar un reporte sobre vos', 'nor one about a plan they host themself');
select is(
  (select count(*)::int from public.get_report_queue(:'faro_id'::uuid, 'resuelto')),
  1,
  'the queue can be filtered by status'
);
call test_helpers.clear_authentication();
select is(
  (select resolution_note || '|' || (resolved_by = :'org1_id'::uuid)::text from public.reports where id = :'rep_member_id'::uuid),
  'hablamos con la persona|true',
  'the note and who resolved it are stored on the report'
);
select is(
  (select count(*)::int from public.panel_audit_log where action = 'report_status' and target_id = :'rep_member_id'::uuid and actor_id = :'org1_id'::uuid),
  2,
  'every status change is in the audit log with who (and a repeat of the same status adds nothing)'
);
call test_helpers.authenticate_as(:'admin1_id'::uuid);
select throws_ok(format($sql$select public.set_report_status(%L::uuid, 'en_revision')$sql$, :'rep_admin_id'::uuid), 'no podés gestionar un reporte sobre vos', 'nobody handles a report about themself');
select is((select status from public.set_report_status(:'rep_org_id'::uuid, 'en_revision')), 'en_revision', 'an admin handles a report about an organizer');
call test_helpers.clear_authentication();
select is((select admin_only from public.panel_audit_log where target_id = :'rep_org_id'::uuid), true, 'and its audit entry is admin-only');
call test_helpers.authenticate_as(:'org1_id'::uuid);
select is((select count(*)::int from public.panel_audit_log where admin_only), 0, 'an organizer cannot read admin-only audit entries');
select is((select count(*)::int from public.get_panel_history(:'faro_id'::uuid) where kind = 'report_status'), 2, 'nor see them in the history');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'admin1_id'::uuid);
select is((select count(*)::int from public.get_panel_history(:'faro_id'::uuid) where kind = 'report_status'), 3, 'an admin sees all three report entries');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'reporter_id'::uuid);
select is((select status from public.reports where id = :'rep_member_id'::uuid), 'resuelto', 'the reporter sees the new status in "mis reportes"');
call test_helpers.clear_authentication();

-- Roles (change_member_role, ticket 005): the panel relies on these rules.
call test_helpers.authenticate_as(:'org1_id'::uuid);
select is((select role::text from public.change_member_role(:'faro_id'::uuid, :'m1_id'::uuid, 'trusted_host', 'organiza buenos planes')), 'trusted_host', 'an organizer grants trusted host');
select throws_ok(format($sql$select public.change_member_role(%L, %L, 'admin', 'quiero')$sql$, :'faro_id'::uuid, :'m1_id'::uuid), 'not allowed to set this role', 'an organizer cannot grant admin');
select throws_ok(format($sql$select public.change_member_role(%L, %L, 'member', 'baja')$sql$, :'faro_id'::uuid, :'admin2_id'::uuid), 'not allowed to change a member with this role', 'an organizer cannot demote an admin');
select throws_ok(format($sql$select public.change_member_role(%L, %L, 'member', 'baja')$sql$, :'faro_id'::uuid, :'org1_id'::uuid), 'cannot change your own role', 'nobody changes their own role');
select is((select role::text from public.change_member_role(:'faro_id'::uuid, :'m1_id'::uuid, 'organizer', 'se suma al equipo')), 'organizer', 'an organizer can grant organizer (roles below admin)');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'admin1_id'::uuid);
select is((select role::text from public.change_member_role(:'faro_id'::uuid, :'m1_id'::uuid, 'admin', 'nueva admin')), 'admin', 'an admin grants admin');
select is((select role::text from public.change_member_role(:'faro_id'::uuid, :'m1_id'::uuid, 'member', 'vuelve a miembro')), 'member', 'and removes it again');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'adminb_id'::uuid);
select throws_ok(format($sql$select public.change_member_role(%L, %L, 'member', 'me bajo')$sql$, :'faro_b_id'::uuid, :'adminb_id'::uuid), 'cannot change your own role', 'the last admin cannot demote themself');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'orgb_id'::uuid);
select throws_ok(format($sql$select public.change_member_role(%L, %L, 'member', 'baja')$sql$, :'faro_b_id'::uuid, :'adminb_id'::uuid), 'not allowed to change a member with this role', 'and an organizer cannot demote the last admin either');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'org1_id'::uuid);
select is((select count(*)::int from public.get_panel_history(:'faro_id'::uuid) where kind = 'role_change'), 4, 'role changes show in the history, newest first');
call test_helpers.clear_authentication();

-- Suspension.
call test_helpers.authenticate_as(:'m2_id'::uuid);
select throws_ok(format($sql$select public.suspend_member(%L, %L, 7, 'x')$sql$, :'faro_id'::uuid, :'m3_id'::uuid), 'solo organizadores y admins pueden suspender', 'a plain member cannot suspend');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'org1_id'::uuid);
select throws_ok(format($sql$select public.suspend_member(%L, %L, 7, '')$sql$, :'faro_id'::uuid, :'m2_id'::uuid), 'hace falta un motivo', 'a suspension needs a reason');
select throws_ok(format($sql$select public.suspend_member(%L, %L, 30, 'grave')$sql$, :'faro_id'::uuid, :'m2_id'::uuid), 'los organizadores suspenden por 7 días', 'an organizer cannot give 30 days');
select throws_ok(format($sql$select public.suspend_member(%L, %L, 10, 'grave')$sql$, :'faro_id'::uuid, :'m2_id'::uuid), 'la suspensión es de 7 o 30 días', 'only 7 or 30 days exist');
select throws_ok(format($sql$select public.suspend_member(%L, %L, 7, 'x')$sql$, :'faro_id'::uuid, :'org1_id'::uuid), 'no podés suspenderte a vos mismo', 'nobody suspends themself');
select throws_ok(format($sql$select public.suspend_member(%L, %L, 7, 'x')$sql$, :'faro_id'::uuid, :'org2_id'::uuid), 'no podés suspender a esta persona', 'an organizer cannot suspend another organizer');
select throws_ok(format($sql$select public.suspend_member(%L, %L, 7, 'x')$sql$, :'faro_id'::uuid, :'admin2_id'::uuid), 'no podés suspender a esta persona', 'nor an admin');
select throws_ok(format($sql$select public.suspend_member(%L, %L, 7, 'x')$sql$, :'faro_id'::uuid, :'memberb_id'::uuid), 'esa persona no es parte de la comunidad', 'nor someone outside the community');
select ok(t between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour', 'an organizer suspends a member for 7 days') from (select public.suspend_member(:'faro_id'::uuid, :'m2_id'::uuid, 7, 'insultó a otra persona') as t) s;
select throws_ok(format($sql$select public.suspend_member(%L, %L, 7, 'otra vez')$sql$, :'faro_id'::uuid, :'m2_id'::uuid), 'esa persona ya está suspendida', 'a suspended member cannot be suspended again');
select is((select suspended_until is not null from public.get_panel_members(:'faro_id'::uuid) where user_id = :'m2_id'::uuid), true, 'the members list shows the suspension');
call test_helpers.clear_authentication();
select is(public.is_member_of(:'faro_id'::uuid, :'m2_id'::uuid), false, 'a suspended member is outside the community for every policy');
select is((select status::text from public.rsvps where event_id = :'e1_id'::uuid and user_id = :'m2_id'::uuid), 'cancelled', 'their upcoming RSVP was released');
select is((select status::text from public.rsvps where event_id = :'e1_id'::uuid and user_id = :'waiter_id'::uuid), 'going', 'and the waitlist moved up');
call test_helpers.authenticate_as(:'m2_id'::uuid);
select is((select count(*)::int from public.communities), 0, 'a suspended member cannot read the community');
select is((select count(*)::int from public.events), 0, 'nor its plans');
select is((select count(*)::int from public.get_my_suspensions()), 1, 'but can ask why: one active suspension');
call test_helpers.clear_authentication();
select is((select source from (select 'audit'::text as source from public.panel_audit_log where action = 'member_suspend' and target_user_id = :'m2_id'::uuid and actor_id = :'org1_id'::uuid and reason = 'insultó a otra persona') s), 'audit', 'the suspension is audited with who and why');

call test_helpers.authenticate_as(:'admin1_id'::uuid);
select ok(t between now() + interval '29 days 23 hours' and now() + interval '30 days 1 hour', 'an admin suspends an organizer for 30 days') from (select public.suspend_member(:'faro_id'::uuid, :'org2_id'::uuid, 30, 'conflicto') as t) s;
call test_helpers.clear_authentication();
select is(public.is_organizer_or_admin(:'faro_id'::uuid, :'org2_id'::uuid), false, 'a suspended organizer loses organizer powers');
call test_helpers.authenticate_as(:'org2_id'::uuid);
select is((select count(*)::int from public.get_my_suspensions()), 1, 'the suspended organizer sees the suspension');
select throws_ok(format($sql$select * from public.get_panel_members(%L)$sql$, :'faro_id'::uuid), 'el panel es solo para organizadores y admins', 'and cannot open the panel');
call test_helpers.clear_authentication();

-- A suspended host stops managing their plans; an organizer still can.
update public.memberships set suspended_until = now() + interval '7 days' where community_id = :'faro_id'::uuid and user_id = :'host_id'::uuid;
select is(public.manages_event(:'e1_id'::uuid, :'host_id'::uuid), false, 'a suspended host no longer manages their plan');
select is(public.manages_event(:'e1_id'::uuid, :'org1_id'::uuid), true, 'an organizer still does');
update public.memberships set suspended_until = now() - interval '1 minute' where community_id = :'faro_id'::uuid and user_id = :'host_id'::uuid;
select is(public.manages_event(:'e1_id'::uuid, :'host_id'::uuid), true, 'an expired suspension has no effect');

-- Lifting.
call test_helpers.authenticate_as(:'org1_id'::uuid);
select throws_ok(format($sql$select public.lift_suspension(%L, %L, 'x')$sql$, :'faro_id'::uuid, :'org2_id'::uuid), 'no podés levantar esta suspensión', 'an organizer cannot lift an organizer''s suspension');
select throws_ok(format($sql$select public.lift_suspension(%L, %L, 'x')$sql$, :'faro_id'::uuid, :'m3_id'::uuid), 'esa persona no está suspendida', 'lifting a suspension that does not exist fails');
select lives_ok(format($sql$select public.lift_suspension(%L, %L, 'ya pidió disculpas')$sql$, :'faro_id'::uuid, :'m2_id'::uuid), 'an organizer lifts a member''s suspension');
call test_helpers.clear_authentication();
select is(public.is_member_of(:'faro_id'::uuid, :'m2_id'::uuid), true, 'the member is back');
select is((select count(*)::int from public.panel_audit_log where action = 'member_unsuspend' and target_user_id = :'m2_id'::uuid), 1, 'lifting is audited');

-- Removal.
call test_helpers.authenticate_as(:'org1_id'::uuid);
select throws_ok(format($sql$select public.remove_member(%L, %L, 'x')$sql$, :'faro_id'::uuid, :'m3_id'::uuid), 'solo un admin puede remover a alguien', 'an organizer cannot remove a member');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'admin1_id'::uuid);
select throws_ok(format($sql$select public.remove_member(%L, %L, 'x')$sql$, :'faro_id'::uuid, :'admin1_id'::uuid), 'no podés removerte a vos mismo', 'an admin cannot remove themself');
select throws_ok(format($sql$select public.remove_member(%L, %L, '')$sql$, :'faro_id'::uuid, :'m3_id'::uuid), 'hace falta un motivo', 'removal needs a reason');
select lives_ok(format($sql$select public.remove_member(%L, %L, 'acoso repetido')$sql$, :'faro_id'::uuid, :'m3_id'::uuid), 'an admin removes a member');
call test_helpers.clear_authentication();
select is((select count(*)::int from public.memberships where community_id = :'faro_id'::uuid and user_id = :'m3_id'::uuid), 0, 'the membership is gone');
select is((select status::text from public.rsvps where event_id = :'e2_id'::uuid and user_id = :'m3_id'::uuid), 'cancelled', 'their upcoming RSVPs were released');
select is((select revoked_at is not null from public.invites where code = 'test023-by-mario'), true, 'their invite links were revoked');
select is((select revoked_at is null from public.invites where code = 'test023-by-admin'), true, 'other people''s invite links are untouched');
select is((select count(*)::int from public.event_cohosts where user_id = :'m3_id'::uuid), 0, 'they stop being co-host of plans here');
select is(public.manages_event(:'e3_id'::uuid, :'m3_id'::uuid), false, 'and no longer manage the plan they hosted');
select is((select count(*)::int from public.panel_audit_log where action = 'member_remove' and target_user_id = :'m3_id'::uuid and reason = 'acoso repetido'), 1, 'the removal is audited');
select throws_ok(
  format($sql$insert into public.memberships (community_id, user_id, role) values (%L, %L, 'member')$sql$, :'faro_id'::uuid, :'m3_id'::uuid),
  'esta persona fue removida de esta comunidad',
  'a removed member cannot be re-added directly'
);
call test_helpers.authenticate_as(:'m3_id'::uuid);
select throws_ok(format($sql$select * from public.redeem_invite('test023-by-admin')$sql$), 'esta persona fue removida de esta comunidad', 'nor come back with an invite link');
select is((select count(*)::int from public.get_my_removals()), 1, 'but can ask why: one removal');
select is((select community_slug from public.get_my_removals()), 'faro-test-023', 'for this community');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'org1_id'::uuid);
select throws_ok(format($sql$select * from public.get_removed_members(%L)$sql$, :'faro_id'::uuid), 'solo un admin puede ver a quienes fueron removidos', 'an organizer cannot list the removed');
select throws_ok(format($sql$select public.reinstate_member(%L, %L, 'x')$sql$, :'faro_id'::uuid, :'m3_id'::uuid), 'solo un admin puede volver a habilitar a alguien', 'an organizer cannot reinstate');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'admin1_id'::uuid);
select is((select count(*)::int from public.get_removed_members(:'faro_id'::uuid)), 1, 'an admin lists who was removed');
select is((select reason from public.get_removed_members(:'faro_id'::uuid)), 'acoso repetido', 'with the reason');
select throws_ok(format($sql$select public.reinstate_member(%L, %L, 'x')$sql$, :'faro_id'::uuid, :'m1_id'::uuid), 'esa persona no fue removida', 'reinstating someone who was not removed fails');
select lives_ok(format($sql$select public.reinstate_member(%L, %L, 'se aclaró todo')$sql$, :'faro_id'::uuid, :'m3_id'::uuid), 'an admin reinstates a removed member');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'m3_id'::uuid);
select is((select count(*)::int from public.get_my_removals()), 0, 'a reinstated person has no removal left');
select is((select joined from public.redeem_invite('test023-by-admin')), true, 'who can then join again with an invite');
call test_helpers.clear_authentication();

-- Settings.
call test_helpers.authenticate_as(:'org1_id'::uuid);
select throws_ok(format($sql$select * from public.update_community_settings(%L, 'Nuevo', 'ocean', 'public', null)$sql$, :'faro_id'::uuid), 'solo un admin puede cambiar los ajustes', 'an organizer cannot change community settings');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'admin1_id'::uuid);
select throws_ok(format($sql$select * from public.update_community_settings(%L, 'x', 'ocean', 'public', null)$sql$, :'faro_id'::uuid), 'el nombre tiene que tener entre 2 y 60 caracteres', 'the name length is checked');
select throws_ok(format($sql$select * from public.update_community_settings(%L, 'Faro de prueba', 'fucsia', 'public', null)$sql$, :'faro_id'::uuid), 'elegí un color de la paleta', 'the color must be in the palette');
select throws_ok(format($sql$select * from public.update_community_settings(%L, 'Faro de prueba', 'ocean', 'public', %L)$sql$, :'faro_id'::uuid, repeat('a', 2001)), 'las reglas pueden tener hasta 2000 caracteres', 'the rules length is capped');
select is(
  (select access_mode::text || '|' || accent_key || '|' || cover_key || '|' || name || '|' || rules from public.update_community_settings(:'faro_id'::uuid, '  Faro de prueba ', 'ocean', 'request', 'respeto primero')),
  'request|ocean|ocean|Faro de prueba|respeto primero',
  'an admin changes name, color, access mode and rules (one color sets accent and cover)'
);
select is((select rules from public.update_community_settings(:'faro_id'::uuid, 'Faro de prueba', 'ocean', 'request', '   ')), null::text, 'blank rules are stored as none');
update public.communities set name = 'hackeado' where id = :'faro_id'::uuid;
call test_helpers.clear_authentication();
select is((select name from public.communities where id = :'faro_id'::uuid), 'Faro de prueba', 'there is no direct update path on communities');
select is(
  (select details -> 'before' ->> 'access_mode' || '>' || (details -> 'after' ->> 'access_mode') from public.panel_audit_log where action = 'settings_update' and community_id = :'faro_id'::uuid order by created_at limit 1),
  'invite_only>request',
  'the settings audit entry carries a before/after diff'
);

-- Audit log: writes only through functions.
call test_helpers.authenticate_as(:'admin1_id'::uuid);
select throws_ok(
  format($sql$insert into public.panel_audit_log (community_id, actor_id, action) values (%L, %L, 'settings_update')$sql$, :'faro_id'::uuid, :'admin1_id'::uuid),
  'new row violates row-level security policy for table "panel_audit_log"',
  'not even an admin can write an audit entry by hand'
);
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'m1_id'::uuid);
select is((select count(*)::int from public.panel_audit_log), 0, 'a plain member reads no audit entries');
select is((select count(*)::int from public.community_removals), 0, 'nor the removals list');
call test_helpers.clear_authentication();

-- Internal helpers are not callable by API roles.
select is(has_function_privilege('authenticated', 'public.release_member_rsvps(uuid, uuid)', 'execute'), false, 'authenticated cannot call release_member_rsvps');
select is(has_function_privilege('authenticated', 'public.report_is_admin_only(uuid)', 'execute'), false, 'authenticated cannot call report_is_admin_only');
select is(has_function_privilege('authenticated', 'public.report_subject_user(uuid)', 'execute'), false, 'authenticated cannot call report_subject_user');
select is(has_function_privilege('anon', 'public.get_removed_members(uuid)', 'execute'), false, 'anon cannot list the removed');
select is(has_function_privilege('anon', 'public.suspend_member(uuid, uuid, integer, text)', 'execute'), false, 'anon cannot suspend');
select is(has_function_privilege('anon', 'public.get_report_queue(uuid, text)', 'execute'), false, 'anon cannot read the reports queue');

select * from finish();
rollback;
