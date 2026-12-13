-- Security advisor (sec-01a): anon can call five SECURITY DEFINER functions, not fifty.
--
-- Supabase's default privileges grant EXECUTE on every new public function
-- to anon and authenticated, and Postgres adds PUBLIC on top, so every
-- SECURITY DEFINER function added so far was callable by anyone holding the
-- (public) anon key, signed in or not. This migration revokes PUBLIC and anon
-- from all of them except the five that really run before a session exists
-- (docs/tickets/sec-01-function-grants.md has the per-function table):
--   get_invite_preview          the invite page, logged out
--   unsubscribe_via_token       the email unsubscribe link
--   is_calendar_feed_token_valid, get_calendar_feed_events   the ICS feed link
--   verify_agent_token          the MCP server, before it has a user
--
-- Signed-in members and service_role keep EXECUTE exactly where they had it
-- (re-granted explicitly, since some of it came through PUBLIC): nothing is
-- granted that was not already callable, so job-only functions stay
-- service_role only. Safe to run twice.
-- Row level security policies are all "to authenticated", so anon never
-- evaluates the policy helper functions (is_member_of and friends).

do $$
declare
  anon_ok constant text[] := array[
    'get_calendar_feed_events',
    'get_invite_preview',
    'is_calendar_feed_token_valid',
    'unsubscribe_via_token',
    'verify_agent_token'
  ];
  r record;
begin
  for r in
    select
      p.oid::regprocedure as sig,
      p.proname::text as name,
      has_function_privilege('authenticated', p.oid, 'execute') as member_can,
      has_function_privilege('service_role', p.oid, 'execute') as job_can
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind in ('f', 'p') and p.prosecdef
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);

    if r.name = any (anon_ok) then
      execute format('grant execute on function %s to anon, authenticated', r.sig);
    elsif r.member_can then
      execute format('grant execute on function %s to authenticated', r.sig);
    end if;

    if r.job_can then
      execute format('grant execute on function %s to service_role', r.sig);
    end if;
  end loop;
end
$$;
