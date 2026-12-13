-- Ticket 026: automatic trusted-host promotion.
--
-- Covers: each rule in isolation (2 plans, 6 responses, 4.0 average, 30 days,
-- no upheld report, not previously demoted), the exact boundaries, only
-- plain members are promoted, suspended members are skipped, cancelled and
-- future plans do not count, manual mode promotes nobody (job and on-demand),
-- every promotion is logged (automatic, no actor, reason), idempotency, who
-- may run/switch it, demotion on an upheld safety report (and only then),
-- resolving being final, the panel history, and that the internal functions
-- are not callable by API roles. Slugs 'faro-test-026' and 'faro-test-026-b'.
begin;
select plan(75);

select test_helpers.create_community('faro-test-026') as faro_id \gset
select test_helpers.create_community('faro-test-026-b') as faro_b_id \gset
update public.communities set trusted_host_promotion = 'manual' where id = :'faro_b_id'::uuid;

-- A member who joined p_days ago and hosted p_plans ended plans, with one
-- response per entry of p_ratings (host_rating), spread over the plans.
create function pg_temp.mk_host(p_comm uuid, p_label text, p_days integer, p_plans integer, p_ratings integer[], p_role public.member_role default 'member')
returns uuid
language plpgsql
as $$
declare
  host uuid := test_helpers.create_user(p_label);
  ev uuid;
  events uuid[] := '{}';
  rater uuid;
  i integer;
begin
  perform test_helpers.add_membership(p_comm, host, p_role);
  update public.memberships set created_at = now() - make_interval(days => p_days) where community_id = p_comm and user_id = host;
  for i in 1..p_plans loop
    insert into public.events (community_id, host_id, type, title, start_at, max_people, status, location_type, address)
      values (p_comm, host, 'casual_meetup', p_label || ' plan ' || i, now() - make_interval(days => 20 + i), 10, 'published', 'in_person', 'club')
      returning id into ev;
    events := events || ev;
  end loop;
  for i in 1..coalesce(array_length(p_ratings, 1), 0) loop
    rater := test_helpers.create_user(p_label || '-r' || i);
    insert into public.feedback (event_id, user_id, rating, host_rating)
      values (events[((i - 1) % p_plans) + 1], rater, 5, p_ratings[i]);
  end loop;
  return host;
end;
$$;

select pg_temp.mk_host(:'faro_id'::uuid, 'ok026', 45, 2, array[5,5,4,4,5,4]) as ok_id \gset
select pg_temp.mk_host(:'faro_id'::uuid, 'boundary026', 30, 2, array[4,4,4,4,4,4]) as boundary_id \gset
select pg_temp.mk_host(:'faro_id'::uuid, 'oneplan026', 45, 1, array[5,5,5,5,5,5]) as oneplan_id \gset
select pg_temp.mk_host(:'faro_id'::uuid, 'fewresp026', 45, 2, array[5,5,5,5,5]) as fewresp_id \gset
select pg_temp.mk_host(:'faro_id'::uuid, 'lowrating026', 45, 2, array[4,4,4,3,3,3]) as lowrating_id \gset
select pg_temp.mk_host(:'faro_id'::uuid, 'newbie026', 29, 2, array[5,5,5,5,5,5]) as newbie_id \gset
select pg_temp.mk_host(:'faro_id'::uuid, 'upheld026', 45, 2, array[5,5,5,5,5,5]) as upheld_id \gset
select pg_temp.mk_host(:'faro_id'::uuid, 'demoted026', 45, 2, array[5,5,5,5,5,5]) as demoted_id \gset
select pg_temp.mk_host(:'faro_id'::uuid, 'susp026', 45, 2, array[5,5,5,5,5,5]) as susp_id \gset
select pg_temp.mk_host(:'faro_id'::uuid, 'org026', 45, 2, array[5,5,5,5,5,5], 'organizer') as org_id \gset
select pg_temp.mk_host(:'faro_id'::uuid, 'cancel026', 45, 2, array[5,5,5,5,5,5]) as cancelled_id \gset
select pg_temp.mk_host(:'faro_id'::uuid, 'future026', 45, 2, array[5,5,5,5,5,5]) as future_id \gset
select pg_temp.mk_host(:'faro_b_id'::uuid, 'manual026', 45, 2, array[5,5,5,5,5,5]) as manual_id \gset

select test_helpers.create_user('admin026') as admin_id \gset
select test_helpers.create_user('organizer026') as organizer_id \gset
select test_helpers.create_user('reporter026') as reporter_id \gset
select test_helpers.create_user('plain026') as plain_id \gset
select test_helpers.create_user('adminb026') as adminb_id \gset
select test_helpers.add_membership(:'faro_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'reporter_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'plain_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_b_id'::uuid, :'adminb_id'::uuid, 'admin');

-- Edge cases made from the eligible shape: a cancelled plan and an unfinished one do not count.
update public.events set status = 'cancelled' where host_id = :'cancelled_id'::uuid and title like '% plan 2';
update public.events set start_at = now() + interval '3 days' where host_id = :'future_id'::uuid and title like '% plan 2';
update public.memberships set suspended_until = now() + interval '7 days' where user_id = :'susp_id'::uuid;
-- An upheld report (not a safety one) about "upheld026", and an earlier manual demotion of "demoted026".
insert into public.reports (reporter_id, target_type, target_id, community_id, reason, status, upheld, resolution_note)
  values (:'reporter_id'::uuid, 'user', :'upheld_id'::uuid, :'faro_id'::uuid, 'spam', 'resuelto', true, 'confirmado');
insert into public.role_changes (community_id, target_user_id, actor_user_id, old_role, new_role, reason)
  values (:'faro_id'::uuid, :'demoted_id'::uuid, :'organizer_id'::uuid, 'trusted_host', 'member', 'ya no organiza');

-- The numbers behind the rules.
select is((select hosted_plans || '/' || responses || '/' || round(avg_host_rating, 2) from public.trusted_host_stats(:'faro_id'::uuid, :'ok_id'::uuid, now())), '2/6/4.50', 'stats: two hosted plans, six responses, average 4.5');
select is((select days_in_community from public.trusted_host_stats(:'faro_id'::uuid, :'newbie_id'::uuid, now())), 29, 'stats: days in the community');
select is((select hosted_plans from public.trusted_host_stats(:'faro_id'::uuid, :'cancelled_id'::uuid, now())), 1, 'a cancelled plan is not a hosted plan');
select is((select hosted_plans from public.trusted_host_stats(:'faro_id'::uuid, :'future_id'::uuid, now())), 1, 'a plan that has not happened yet is not a hosted plan');
select is((select upheld_reports from public.trusted_host_stats(:'faro_id'::uuid, :'upheld_id'::uuid, now())), 1, 'stats: an upheld report counts');
select is((select was_demoted from public.trusted_host_stats(:'faro_id'::uuid, :'demoted_id'::uuid, now())), true, 'stats: an earlier demotion counts');

-- Rule by rule.
select is(public.trusted_host_eligible(:'faro_id'::uuid, :'ok_id'::uuid, now()), true, 'meets every rule');
select is(public.trusted_host_eligible(:'faro_id'::uuid, :'boundary_id'::uuid, now()), true, 'exactly 2 plans, 6 responses, 4.0 average and 30 days is enough');
select is(public.trusted_host_eligible(:'faro_id'::uuid, :'oneplan_id'::uuid, now()), false, 'one plan is not enough');
select is(public.trusted_host_eligible(:'faro_id'::uuid, :'fewresp_id'::uuid, now()), false, 'five responses are not enough');
select is(public.trusted_host_eligible(:'faro_id'::uuid, :'lowrating_id'::uuid, now()), false, 'an average of 3.5 is not enough');
select is(public.trusted_host_eligible(:'faro_id'::uuid, :'newbie_id'::uuid, now()), false, '29 days is not enough');
select is(public.trusted_host_eligible(:'faro_id'::uuid, :'upheld_id'::uuid, now()), false, 'an upheld report blocks it');
select is(public.trusted_host_eligible(:'faro_id'::uuid, :'demoted_id'::uuid, now()), false, 'someone demoted before is not promoted again by the job');
select is(public.trusted_host_eligible(:'faro_id'::uuid, :'cancelled_id'::uuid, now()), false, 'a cancelled plan does not count towards the two');
select is(public.trusted_host_eligible(:'faro_id'::uuid, :'future_id'::uuid, now()), false, 'nor an unfinished one');
select is(public.trusted_host_eligible(:'faro_id'::uuid, :'ok_id'::uuid, now() - interval '20 days'), false, 'the clock is the one passed in: 20 days ago they had not joined long enough');

-- The run.
select is(public.promote_trusted_hosts_for(:'faro_id'::uuid, now()), 2, 'a run promotes exactly the two who qualify');
select is((select role::text from public.memberships where user_id = :'ok_id'::uuid), 'trusted_host', 'the qualifying member is a trusted host');
select is((select role::text from public.memberships where user_id = :'boundary_id'::uuid), 'trusted_host', 'so is the one on every boundary');
select is((select count(*)::int from public.memberships where community_id = :'faro_id'::uuid and role = 'trusted_host'), 2, 'and nobody else');
select is((select role::text from public.memberships where user_id = :'susp_id'::uuid), 'member', 'a suspended member is skipped');
select is((select role::text from public.memberships where user_id = :'org_id'::uuid), 'organizer', 'an organizer is never touched');
select is(
  (select automatic::text || '|' || (actor_user_id is null)::text || '|' || old_role || '>' || new_role || '|' || (btrim(reason) <> '')::text
     from public.role_changes where target_user_id = :'ok_id'::uuid),
  'true|true|member>trusted_host|true',
  'the promotion is logged: automatic, no person as actor, with a reason'
);
select is((select count(*)::int from public.role_changes where automatic), 2, 'one log row per promotion');
select is(public.promote_trusted_hosts_for(:'faro_id'::uuid, now()), 0, 'a second run promotes nobody new');
select is((select count(*)::int from public.role_changes where automatic), 2, 'and logs nothing more');

-- Manual mode.
select is(public.promote_trusted_hosts_for(:'faro_b_id'::uuid, now()), 0, 'a manual community promotes nobody');
select is(public.promote_trusted_hosts(now()), 0, 'and neither does the nightly job');
select is((select role::text from public.memberships where user_id = :'manual_id'::uuid), 'member', 'the eligible member of the manual community is still a member');
select pg_temp.mk_host(:'faro_id'::uuid, 'late026', 40, 2, array[5,5,5,5,5,5]) as late_id \gset
select is(public.promote_trusted_hosts(now()), 1, 'the nightly job promotes in automatic communities only');
select is((select role::text from public.memberships where user_id = :'late_id'::uuid), 'trusted_host', 'the late qualifier is promoted by the job');
select is((select role::text from public.memberships where user_id = :'manual_id'::uuid), 'member', 'the manual community is still untouched');

-- Who may run and switch it.
call test_helpers.authenticate_as(:'plain_id'::uuid);
select throws_ok(format($sql$select public.run_trusted_host_promotion(%L)$sql$, :'faro_id'::uuid), 'solo un admin puede revisar las promociones', 'a member cannot run the review');
select throws_ok(format($sql$select public.set_trusted_host_promotion(%L, 'manual')$sql$, :'faro_id'::uuid), 'solo un admin puede cambiar los ajustes', 'a member cannot switch the mode');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'organizer_id'::uuid);
select throws_ok(format($sql$select public.run_trusted_host_promotion(%L)$sql$, :'faro_id'::uuid), 'solo un admin puede revisar las promociones', 'an organizer cannot run the review');
select throws_ok(format($sql$select public.set_trusted_host_promotion(%L, 'manual')$sql$, :'faro_id'::uuid), 'solo un admin puede cambiar los ajustes', 'nor switch the mode');
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'adminb_id'::uuid);
select throws_ok(format($sql$select public.run_trusted_host_promotion(%L)$sql$, :'faro_b_id'::uuid), 'la promoción automática está apagada en esta comunidad', 'an admin cannot run the review in manual mode');
select throws_ok(format($sql$select public.set_trusted_host_promotion(%L, 'sometimes')$sql$, :'faro_b_id'::uuid), 'modo de promoción inválido', 'an unknown mode is refused');
select is(public.set_trusted_host_promotion(:'faro_b_id'::uuid, 'auto'), 'auto', 'an admin switches to automatic');
select is(public.run_trusted_host_promotion(:'faro_b_id'::uuid), 1, 'and the on-demand review then promotes the eligible member');
select is(public.set_trusted_host_promotion(:'faro_b_id'::uuid, 'auto'), 'auto', 'switching to the same mode is a no-op');
select is(public.set_trusted_host_promotion(:'faro_b_id'::uuid, 'manual'), 'manual', 'and back to manual');
call test_helpers.clear_authentication();
select is((select count(*)::int from public.panel_audit_log where community_id = :'faro_b_id'::uuid and action = 'settings_update'), 2, 'each real switch is audited once');
select is((select count(*)::int from public.panel_audit_log where community_id = :'faro_b_id'::uuid and details -> 'before' ->> 'trusted_host_promotion' = 'auto' and details -> 'after' ->> 'trusted_host_promotion' = 'manual'), 1, 'with before and after');

-- Demotion on an upheld safety report.
insert into public.reports (reporter_id, target_type, target_id, community_id, reason) values (:'reporter_id'::uuid, 'user', :'ok_id'::uuid, :'faro_id'::uuid, 'harassment') returning id as rep_safety_id \gset
insert into public.reports (reporter_id, target_type, target_id, community_id, reason) values (:'reporter_id'::uuid, 'user', :'boundary_id'::uuid, :'faro_id'::uuid, 'unsafe') returning id as rep_notupheld_id \gset
insert into public.reports (reporter_id, target_type, target_id, community_id, reason) values (:'reporter_id'::uuid, 'user', :'late_id'::uuid, :'faro_id'::uuid, 'spam') returning id as rep_spam_id \gset
select id as late_event_id from public.events where host_id = :'late_id'::uuid limit 1 \gset
call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is((select status from public.set_report_status(:'rep_notupheld_id'::uuid, 'resuelto', 'no se pudo confirmar', false)), 'resuelto', 'an organizer resolves a safety report as not upheld');
select is((select role::text from public.memberships where user_id = :'boundary_id'::uuid), 'trusted_host', 'which does not demote anyone');
select is((select upheld from public.reports where id = :'rep_notupheld_id'::uuid), false, 'and is stored as not upheld');
select is((select status from public.set_report_status(:'rep_spam_id'::uuid, 'resuelto', 'era spam', true)), 'resuelto', 'an upheld report that is not a safety one');
select is((select role::text from public.memberships where user_id = :'late_id'::uuid), 'trusted_host', 'does not demote');
select is((select upheld from public.reports where id = :'rep_spam_id'::uuid), true, 'but is stored as upheld');
select is((select status from public.set_report_status(:'rep_safety_id'::uuid, 'en_revision')), 'en_revision', 'a safety report goes in review first');
select is((select role::text from public.memberships where user_id = :'ok_id'::uuid), 'trusted_host', 'which changes nothing');
select is((select status from public.set_report_status(:'rep_safety_id'::uuid, 'resuelto', 'confirmado con testigos', true)), 'resuelto', 'an organizer resolves it as upheld');
select is((select role::text from public.memberships where user_id = :'ok_id'::uuid), 'member', 'the trusted host is demoted right away');
select is(
  (select (actor_user_id = :'organizer_id'::uuid)::text || '|' || automatic::text || '|' || old_role || '>' || new_role || '|' || reason
     from public.role_changes where target_user_id = :'ok_id'::uuid and new_role = 'member'),
  'true|false|trusted_host>member|reporte de seguridad confirmado',
  'the demotion is logged with the organizer who decided it'
);
select is((select (details ->> 'demoted')::boolean from public.panel_audit_log where target_id = :'rep_safety_id'::uuid and details ->> 'to' = 'resuelto'), true, 'and the report audit entry says so');
call test_helpers.clear_authentication();
select is((select upheld_reports from (select * from public.trusted_host_stats(:'faro_id'::uuid, :'ok_id'::uuid, now())) s), 1, 'the upheld report now counts against them');
select is(public.trusted_host_eligible(:'faro_id'::uuid, :'ok_id'::uuid, now()), false, 'so the job does not promote them again');
call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is((select status from public.set_report_status(:'rep_safety_id'::uuid, 'en_revision')), 'resuelto', 'a resolved report stays resolved');
select is((select status from public.set_report_status(:'rep_safety_id'::uuid, 'resuelto', 'otra nota', false)), 'resuelto', 'resolving again changes nothing');
select is((select upheld from public.reports where id = :'rep_safety_id'::uuid), true, 'including whether it was upheld');
call test_helpers.clear_authentication();

-- A safety report about a plan counts for its host.
insert into public.reports (reporter_id, target_type, target_id, reason) values (:'reporter_id'::uuid, 'event', :'late_event_id'::uuid, 'unsafe') returning id as rep_event_id \gset
call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is((select community_id from public.reports where id = :'rep_event_id'::uuid), :'faro_id'::uuid, 'the plan report lands in the plan''s community');
select is((select status from public.set_report_status(:'rep_event_id'::uuid, 'resuelto', 'el lugar no era seguro', true)), 'resuelto', 'an upheld safety report about a plan');
select is((select role::text from public.memberships where user_id = :'late_id'::uuid), 'member', 'demotes its host');
call test_helpers.clear_authentication();

-- History shows automatic changes.
call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is((select count(*)::int from public.get_panel_history(:'faro_id'::uuid) where kind = 'role_change' and actor_name = 'automático'), 3, 'the panel history lists the automatic promotions as "automático"');
select is((select count(*)::int from public.get_panel_history(:'faro_id'::uuid) where kind = 'role_change' and actor_name = 'automático' and (details ->> 'automatic')::boolean), 3, 'flagged in the details');
call test_helpers.clear_authentication();

-- Privileges.
select is(has_function_privilege('authenticated', 'public.promote_trusted_hosts(timestamptz)', 'execute'), false, 'members cannot call the nightly job');
select is(has_function_privilege('service_role', 'public.promote_trusted_hosts(timestamptz)', 'execute'), true, 'the service role can');
select is(has_function_privilege('authenticated', 'public.promote_trusted_hosts_for(uuid, timestamptz)', 'execute'), false, 'members cannot promote one community directly');
select is(has_function_privilege('authenticated', 'public.trusted_host_stats(uuid, uuid, timestamptz)', 'execute'), false, 'nor read anybody''s stats');
select is(has_function_privilege('authenticated', 'public.trusted_host_eligible(uuid, uuid, timestamptz)', 'execute'), false, 'nor eligibility');
select is(has_function_privilege('anon', 'public.run_trusted_host_promotion(uuid)', 'execute'), false, 'anon cannot run the review');
select is(has_function_privilege('anon', 'public.set_trusted_host_promotion(uuid, text)', 'execute'), false, 'anon cannot switch the mode');
select is(has_function_privilege('anon', 'public.set_report_status(uuid, text, text, boolean)', 'execute'), false, 'anon cannot resolve reports');

select * from finish();
rollback;
