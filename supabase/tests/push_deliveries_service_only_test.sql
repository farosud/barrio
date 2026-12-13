-- Security advisor (sec-01c): notification_push_deliveries is service role only.
begin;
select plan(7);

select is(
  (select relrowsecurity from pg_class where oid = 'public.notification_push_deliveries'::regclass),
  true,
  'row level security is on'
);

select is(
  (select count(*)::int from information_schema.role_table_grants
   where table_schema = 'public' and table_name = 'notification_push_deliveries'
     and grantee in ('anon', 'authenticated', 'PUBLIC')),
  0,
  'anon and authenticated have no table privileges'
);

select is(
  (select array_agg(policyname::text order by policyname::text) from pg_policies
   where schemaname = 'public' and tablename = 'notification_push_deliveries'),
  array['push deliveries are service role only'],
  'the only policy is the explicit deny-all one'
);

select is(
  (select bool_and(qual = 'false' and with_check = 'false' and roles::text = '{anon,authenticated}')
   from pg_policies where schemaname = 'public' and tablename = 'notification_push_deliveries'),
  true,
  'the policy denies everything to anon and authenticated'
);

select is(
  has_table_privilege('service_role', 'public.notification_push_deliveries', 'select')
    and has_table_privilege('service_role', 'public.notification_push_deliveries', 'insert')
    and has_table_privilege('service_role', 'public.notification_push_deliveries', 'update'),
  true,
  'the push job (service_role) can still read and write it'
);

set local role authenticated;
select throws_ok(
  'select * from public.notification_push_deliveries',
  '42501',
  null,
  'a signed-in member cannot read the ledger'
);
reset role;

set local role anon;
select throws_ok(
  'select * from public.notification_push_deliveries',
  '42501',
  null,
  'anon cannot read the ledger'
);
reset role;

select * from finish();
rollback;
