-- Preview hardening: job-only functions are executable by service_role
-- only, never by anon or authenticated; and every function has a pinned
-- search_path.
begin;
select plan(37);

select is(has_function_privilege('anon', 'public.enqueue_due_reminders(timestamptz)', 'execute'), false, 'anon cannot execute enqueue_due_reminders(timestamptz) (reminders job)');
select is(has_function_privilege('authenticated', 'public.enqueue_due_reminders(timestamptz)', 'execute'), false, 'authenticated cannot execute enqueue_due_reminders(timestamptz) (reminders job)');
select is(has_function_privilege('service_role', 'public.enqueue_due_reminders(timestamptz)', 'execute'), true, 'service_role can execute enqueue_due_reminders(timestamptz) (reminders job)');
select is(has_function_privilege('anon', 'public.get_pending_notification_emails()', 'execute'), false, 'anon cannot execute get_pending_notification_emails() (reminders job)');
select is(has_function_privilege('authenticated', 'public.get_pending_notification_emails()', 'execute'), false, 'authenticated cannot execute get_pending_notification_emails() (reminders job)');
select is(has_function_privilege('service_role', 'public.get_pending_notification_emails()', 'execute'), true, 'service_role can execute get_pending_notification_emails() (reminders job)');
select is(has_function_privilege('anon', 'public.reliability_outcomes(uuid, timestamptz)', 'execute'), false, 'anon cannot execute reliability_outcomes(uuid, timestamptz) (no-shows job)');
select is(has_function_privilege('authenticated', 'public.reliability_outcomes(uuid, timestamptz)', 'execute'), false, 'authenticated cannot execute reliability_outcomes(uuid, timestamptz) (no-shows job)');
select is(has_function_privilege('service_role', 'public.reliability_outcomes(uuid, timestamptz)', 'execute'), true, 'service_role can execute reliability_outcomes(uuid, timestamptz) (no-shows job)');
select is(has_function_privilege('anon', 'public.recent_no_show_tier(uuid, timestamptz)', 'execute'), false, 'anon cannot execute recent_no_show_tier(uuid, timestamptz) (no-shows job)');
select is(has_function_privilege('authenticated', 'public.recent_no_show_tier(uuid, timestamptz)', 'execute'), false, 'authenticated cannot execute recent_no_show_tier(uuid, timestamptz) (no-shows job)');
select is(has_function_privilege('service_role', 'public.recent_no_show_tier(uuid, timestamptz)', 'execute'), true, 'service_role can execute recent_no_show_tier(uuid, timestamptz) (no-shows job)');
select is(has_function_privilege('anon', 'public.mark_due_no_shows(timestamptz)', 'execute'), false, 'anon cannot execute mark_due_no_shows(timestamptz) (no-shows job)');
select is(has_function_privilege('authenticated', 'public.mark_due_no_shows(timestamptz)', 'execute'), false, 'authenticated cannot execute mark_due_no_shows(timestamptz) (no-shows job)');
select is(has_function_privilege('service_role', 'public.mark_due_no_shows(timestamptz)', 'execute'), true, 'service_role can execute mark_due_no_shows(timestamptz) (no-shows job)');
select is(has_function_privilege('anon', 'public.push_can_read_event(uuid, uuid)', 'execute'), false, 'anon cannot execute push_can_read_event(uuid, uuid) (push job)');
select is(has_function_privilege('authenticated', 'public.push_can_read_event(uuid, uuid)', 'execute'), false, 'authenticated cannot execute push_can_read_event(uuid, uuid) (push job)');
select is(has_function_privilege('service_role', 'public.push_can_read_event(uuid, uuid)', 'execute'), true, 'service_role can execute push_can_read_event(uuid, uuid) (push job)');
select is(has_function_privilege('anon', 'public.get_pending_push_deliveries(integer, timestamptz)', 'execute'), false, 'anon cannot execute get_pending_push_deliveries(integer, timestamptz) (push job)');
select is(has_function_privilege('authenticated', 'public.get_pending_push_deliveries(integer, timestamptz)', 'execute'), false, 'authenticated cannot execute get_pending_push_deliveries(integer, timestamptz) (push job)');
select is(has_function_privilege('service_role', 'public.get_pending_push_deliveries(integer, timestamptz)', 'execute'), true, 'service_role can execute get_pending_push_deliveries(integer, timestamptz) (push job)');
select is(has_function_privilege('anon', 'public.claim_push_delivery(uuid, uuid)', 'execute'), false, 'anon cannot execute claim_push_delivery(uuid, uuid) (push job)');
select is(has_function_privilege('authenticated', 'public.claim_push_delivery(uuid, uuid)', 'execute'), false, 'authenticated cannot execute claim_push_delivery(uuid, uuid) (push job)');
select is(has_function_privilege('service_role', 'public.claim_push_delivery(uuid, uuid)', 'execute'), true, 'service_role can execute claim_push_delivery(uuid, uuid) (push job)');
select is(has_function_privilege('anon', 'public.complete_push_delivery(uuid, uuid, text)', 'execute'), false, 'anon cannot execute complete_push_delivery(uuid, uuid, text) (push job)');
select is(has_function_privilege('authenticated', 'public.complete_push_delivery(uuid, uuid, text)', 'execute'), false, 'authenticated cannot execute complete_push_delivery(uuid, uuid, text) (push job)');
select is(has_function_privilege('service_role', 'public.complete_push_delivery(uuid, uuid, text)', 'execute'), true, 'service_role can execute complete_push_delivery(uuid, uuid, text) (push job)');
select is(has_function_privilege('anon', 'public.promote_trusted_hosts(timestamptz)', 'execute'), false, 'anon cannot execute promote_trusted_hosts(timestamptz) (promotion job)');
select is(has_function_privilege('authenticated', 'public.promote_trusted_hosts(timestamptz)', 'execute'), false, 'authenticated cannot execute promote_trusted_hosts(timestamptz) (promotion job)');
select is(has_function_privilege('service_role', 'public.promote_trusted_hosts(timestamptz)', 'execute'), true, 'service_role can execute promote_trusted_hosts(timestamptz) (promotion job)');
select is(has_function_privilege('anon', 'public.promote_trusted_hosts_for(uuid, timestamptz)', 'execute'), false, 'anon cannot execute promote_trusted_hosts_for(uuid, timestamptz) (promotion job)');
select is(has_function_privilege('authenticated', 'public.promote_trusted_hosts_for(uuid, timestamptz)', 'execute'), false, 'authenticated cannot execute promote_trusted_hosts_for(uuid, timestamptz) (promotion job)');
select is(has_function_privilege('service_role', 'public.promote_trusted_hosts_for(uuid, timestamptz)', 'execute'), true, 'service_role can execute promote_trusted_hosts_for(uuid, timestamptz) (promotion job)');
select is(has_function_privilege('anon', 'public.hard_delete_due_accounts(timestamptz)', 'execute'), false, 'anon cannot execute hard_delete_due_accounts(timestamptz) (account-deletion job)');
select is(has_function_privilege('authenticated', 'public.hard_delete_due_accounts(timestamptz)', 'execute'), false, 'authenticated cannot execute hard_delete_due_accounts(timestamptz) (account-deletion job)');
select is(has_function_privilege('service_role', 'public.hard_delete_due_accounts(timestamptz)', 'execute'), true, 'service_role can execute hard_delete_due_accounts(timestamptz) (account-deletion job)');

-- Security advisor function_search_path_mutable: none left in public or test_helpers.
select is(
  (select count(*)::int
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'test_helpers')
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  0,
  'every public and test_helpers function has a fixed search_path'
);

select * from finish();
rollback;
