-- Ticket 016: report a person - the unified category CHECK constraint, the
-- confidential read (reporter and that community's organizers/admins
-- only, never the reported person or another plain member), the
-- also-block option, the default/updatable status, and that only an
-- organizer/admin of the right community can move it. Fixture slug
-- 'faro-test-016b' (sibling of conduct_test.sql's 'faro-test-016'), never
-- 'faro' or 'faro-test'.
begin;
select plan(14);

select test_helpers.create_community('faro-test-016b') as faro_id \gset

select test_helpers.create_user('rp-reporter') as reporter_id \gset
select test_helpers.create_user('rp-target') as target_id \gset
select test_helpers.create_user('rp-organizer') as organizer_id \gset
select test_helpers.create_user('rp-other-member') as other_member_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'reporter_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'target_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'other_member_id'::uuid, 'member');

-- The unified category set: only the five ticket 016 asks for.
call test_helpers.authenticate_as(:'reporter_id'::uuid);
select lives_ok(
  format(
    $sql$insert into public.reports (reporter_id, target_type, target_id, community_id, reason)
         values (%L, 'user', %L, %L, 'unsafe')$sql$,
    :'reporter_id'::uuid, :'target_id'::uuid, :'faro_id'::uuid
  ),
  'a report with a valid unified category (unsafe) can be filed'
);

select throws_ok(
  format(
    $sql$insert into public.reports (reporter_id, target_type, target_id, community_id, reason)
         values (%L, 'user', %L, %L, 'inapropiado')$sql$,
    :'reporter_id'::uuid, :'target_id'::uuid, :'faro_id'::uuid
  ),
  'new row for relation "reports" violates check constraint "reports_reason_check"',
  'an old/made-up category is rejected by the CHECK constraint'
);
call test_helpers.clear_authentication();

select id as report_id from public.reports where reporter_id = :'reporter_id'::uuid and reason = 'unsafe' \gset

select is(
  (select status from public.reports where id = :'report_id'::uuid),
  'recibido',
  'a new report defaults to status recibido'
);

-- Confidentiality: reporter and that community's organizers/admins only -
-- never the reported person, never another plain member.
call test_helpers.authenticate_as(:'reporter_id'::uuid);
select is(
  (select count(*)::int from public.reports where id = :'report_id'::uuid),
  1,
  'the reporter can read their own report'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is(
  (select count(*)::int from public.reports where id = :'report_id'::uuid),
  1,
  'an organizer of the report''s own community can read it'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'target_id'::uuid);
select is(
  (select count(*)::int from public.reports where id = :'report_id'::uuid),
  0,
  'the reported person can never read a report about themself'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'other_member_id'::uuid);
select is(
  (select count(*)::int from public.reports where id = :'report_id'::uuid),
  0,
  'another plain member of the same community cannot read it'
);
call test_helpers.clear_authentication();

-- set_report_status(): organizer/admin only, for the report's own community.
call test_helpers.authenticate_as(:'reporter_id'::uuid);
select throws_ok(
  format($sql$select public.set_report_status(%L::uuid, 'en_revision')$sql$, :'report_id'::uuid),
  'only an organizer or admin of that community can update this report',
  'the reporter themself cannot change the status'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'target_id'::uuid);
select throws_ok(
  format($sql$select public.set_report_status(%L::uuid, 'en_revision')$sql$, :'report_id'::uuid),
  'only an organizer or admin of that community can update this report',
  'the reported person cannot change the status either'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select lives_ok(
  format($sql$select public.set_report_status(%L::uuid, 'en_revision')$sql$, :'report_id'::uuid),
  'an organizer of that community can move the status forward'
);
call test_helpers.clear_authentication();

select is(
  (select status from public.reports where id = :'report_id'::uuid),
  'en_revision',
  'the status actually changed'
);

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select throws_ok(
  format($sql$select public.set_report_status(%L::uuid, 'archivado')$sql$, :'report_id'::uuid),
  'invalid report status',
  'an unknown status value is rejected'
);
call test_helpers.clear_authentication();

-- An organizer of a *different* community cannot touch this report.
select test_helpers.create_community('faro-test-016b-other') as other_faro_id \gset
select test_helpers.create_user('rp-other-org') as other_organizer_id \gset
select test_helpers.add_membership(:'other_faro_id'::uuid, :'other_organizer_id'::uuid, 'organizer');

call test_helpers.authenticate_as(:'other_organizer_id'::uuid);
select throws_ok(
  format($sql$select public.set_report_status(%L::uuid, 'resuelto')$sql$, :'report_id'::uuid),
  'only an organizer or admin of that community can update this report',
  'an organizer of a different community cannot update this report'
);
call test_helpers.clear_authentication();

-- The reporter still sees the updated status via "mis reportes" (plain select).
call test_helpers.authenticate_as(:'reporter_id'::uuid);
select is(
  (select status from public.reports where id = :'report_id'::uuid),
  'en_revision',
  'the reporter sees the organizer''s status update'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
