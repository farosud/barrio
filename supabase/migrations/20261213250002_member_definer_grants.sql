-- Security advisor (sec-01b): members cannot call trigger functions or is_last_admin.
--
-- Trigger functions: Postgres only checks EXECUTE on a trigger function when
-- the trigger is created, never when it fires, so no role needs it. They were
-- still reachable as /rest/v1/rpc/<name> (they only error, but they are noise
-- in the API and in the advisor).
-- is_last_admin(community, user) is read only by other SECURITY DEFINER
-- functions (change_member_role, remove_member) and by pgTAP as the table
-- owner. As an RPC it would tell any member whether any user id is the last
-- admin of any community.
--
-- Everything else members can call is documented per function in
-- docs/tickets/sec-01-function-grants.md. Safe to run twice.

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and (p.prorettype = 'pg_catalog.trigger'::regtype or p.proname = 'is_last_admin')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
  end loop;
end
$$;
