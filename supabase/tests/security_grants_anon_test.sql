-- Security advisor (sec-01a): pin who can call SECURITY DEFINER functions.
--
-- A SECURITY DEFINER function runs with its owner's rights, so one that anon
-- can call over /rest/v1/rpc is a hole unless it was written for logged-out
-- callers. This test lists the five that are, by name: adding a sixth (or a
-- new function whose grants were left at Supabase's default) fails CI here.
--
-- If you added a function on purpose for logged-out callers, add its name to
-- the list below AND to docs/tickets/sec-01-function-grants.md with a
-- one-line reason. Otherwise end your migration with:
--   revoke execute on function public.my_fn(args) from public, anon;
begin;
select plan(3);

select is(
  (select coalesce(array_agg(p.proname::text order by p.proname::text), '{}'::text[])
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prokind in ('f', 'p') and p.prosecdef
     and has_function_privilege('anon', p.oid, 'execute')),
  array[
    'get_calendar_feed_events',
    'get_invite_preview',
    'is_calendar_feed_token_valid',
    'unsubscribe_via_token',
    'verify_agent_token'
  ],
  'anon can execute only these SECURITY DEFINER functions (logged-out invite, unsubscribe, calendar feed and MCP token paths)'
);

select is(
  (select count(*)::int
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prokind in ('f', 'p') and p.prosecdef
     and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where a.grantee = 0 and a.privilege_type = 'EXECUTE')),
  0,
  'no SECURITY DEFINER function keeps the PUBLIC execute default'
);

select is(
  (select count(*)::int
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prokind in ('f', 'p') and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  0,
  'every SECURITY DEFINER function pins its search_path'
);


select * from finish();
rollback;
