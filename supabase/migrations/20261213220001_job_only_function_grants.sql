-- Preview hardening: job-only functions are callable by service_role only.
--
-- Supabase's default privileges grant EXECUTE on every new public function
-- to anon and authenticated directly, so "revoke ... from public" alone
-- (ticket 010's reminders) left the job functions callable over the API.
-- Later tickets revoke from public, anon and authenticated explicitly; this
-- migration makes that true for every job-only function, idempotently.
--
-- Matches the hotfix already applied on the preview database
-- (preview_revoke_job_only_function_grants), so re-running it there is a no-op.
-- promote_trusted_hosts_for is the per-community step of the nightly
-- promotion job and is included too (already revoked in ticket 026).

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        -- pnpm job:reminders (ticket 010)
        'enqueue_due_reminders',
        'get_pending_notification_emails',
        -- no-show job helpers (ticket 022)
        'reliability_outcomes',
        'recent_no_show_tier',
        'mark_due_no_shows',
        -- pnpm job:push (ticket 024)
        'push_can_read_event',
        'get_pending_push_deliveries',
        'claim_push_delivery',
        'complete_push_delivery',
        -- nightly trusted-host promotion (ticket 026)
        'promote_trusted_hosts',
        'promote_trusted_hosts_for'
      )
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end
$$;
