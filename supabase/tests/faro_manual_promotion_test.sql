-- Decision 1 (Emi, 13 Dec 2026): Faro uses manual trusted-host promotion.
-- supabase/seed.sql sets the seeded Faro community to 'manual'; every other
-- community keeps the default 'auto'.
begin;
select plan(3);

select is(
  (select trusted_host_promotion from public.communities where slug = 'faro'),
  'manual',
  'the seeded Faro community is on manual trusted-host promotion'
);

select is(
  (select column_default from information_schema.columns
    where table_schema = 'public' and table_name = 'communities' and column_name = 'trusted_host_promotion'),
  '''auto''::text',
  'the default for other communities is still automatic'
);

select test_helpers.create_community('faro-test-dec1', 'faro test dec1') as c_id \gset
select is(
  (select trusted_host_promotion from public.communities where id = :'c_id'::uuid),
  'auto',
  'a new community is still on automatic promotion'
);

select * from finish();
rollback;
