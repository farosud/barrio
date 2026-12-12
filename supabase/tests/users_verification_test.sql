-- Ticket 003: the age-gate record on sign-up, and email_verified_at as an
-- owner-writable column (the verify flow sets it after a successful
-- supabase.auth.verifyOtp(), running as the member's own session).
begin;
select plan(5);

select test_helpers.create_user('mayor') as adult_id \gset
select test_helpers.create_user('otro') as other_id \gset

update auth.users set raw_user_meta_data = '{"is_adult_confirmed": true}'::jsonb where id = :'adult_id'::uuid;

select is(
  (select email_verified_at from public.users where id = :'adult_id'::uuid),
  null::timestamptz,
  'email_verified_at starts null for a new user'
);

select is(
  (select is_adult_confirmed from public.users where id = :'other_id'::uuid),
  false,
  'is_adult_confirmed defaults to false when sign-up metadata has no flag'
);

call test_helpers.authenticate_as(:'adult_id'::uuid);

update public.users set email_verified_at = '2026-01-01T00:00:00Z' where id = :'adult_id'::uuid;

select is(
  (select email_verified_at from public.users where id = :'adult_id'::uuid),
  '2026-01-01T00:00:00Z'::timestamptz,
  'a member can set their own email_verified_at (the verify flow does this)'
);

call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'other_id'::uuid);

-- Attempt to tamper with someone else's verification status.
update public.users set email_verified_at = '2099-01-01T00:00:00Z' where id = :'adult_id'::uuid;

call test_helpers.clear_authentication();

select is(
  (select email_verified_at from public.users where id = :'adult_id'::uuid),
  '2026-01-01T00:00:00Z'::timestamptz,
  'another member''s update attempt does not change it'
);

select is(
  (select email_verified_at from public.users where id = :'other_id'::uuid),
  null::timestamptz,
  'the attacker''s own row was not affected either (no side effect)'
);

select * from finish();
rollback;
