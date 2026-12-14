-- P0G-11: the columns 20261214130001_p0g11_onboarding_full.sql added for
-- the rest of spec 3.2's onboarding flow (screens 2, 4, 5 and 9).
--   - profiles.life_status / goal_tags are public-within-community, same
--     as interests (ticket 002) - checked against profiles_privacy_test.sql's
--     existing "fellow member reads public fields" scenario.
--   - profile_private.plan_group_size / plan_energy / organize_note stay
--     private to the owner, same as every other explicit answer in that
--     table (zones, availability) - inherits ticket 002's RLS.
--   - every new check constraint rejects an out-of-taxonomy value.
begin;
select plan(9);

select test_helpers.create_user('alice') as alice_id \gset
select test_helpers.create_user('bob') as bob_id \gset
select test_helpers.create_community('faro-test') as faro_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'alice_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'bob_id'::uuid, 'member');

call test_helpers.authenticate_as(:'alice_id'::uuid);

update public.profiles set life_status = 'freelance', goal_tags = array['mi carrera', 'aprender algo nuevo']
  where user_id = :'alice_id'::uuid;

update public.profile_private set
  plan_group_size = 'chico',
  plan_energy = 'tranqui',
  organize_note = 'una caminata los sábados'
where user_id = :'alice_id'::uuid;

select is(
  (select life_status from public.profiles where user_id = :'alice_id'::uuid),
  'freelance',
  'life_status saves a valid screen-2 answer'
);

select is(
  (select goal_tags from public.profiles where user_id = :'alice_id'::uuid),
  array['mi carrera', 'aprender algo nuevo'],
  'goal_tags saves the screen-4 multi-select chips'
);

select is(
  (select plan_group_size || ',' || plan_energy from public.profile_private where user_id = :'alice_id'::uuid),
  'chico,tranqui',
  'screen 5''s group size and energy both save'
);

select throws_ok(
  format($$ update public.profiles set life_status = 'astronauta' where user_id = %L $$, :'alice_id'),
  23514,
  null,
  'life_status is constrained to the fixed chip list'
);

select throws_ok(
  format($$ update public.profile_private set plan_group_size = 'enorme' where user_id = %L $$, :'alice_id'),
  23514,
  null,
  'plan_group_size is constrained to the fixed chip list'
);

select throws_ok(
  format($$ update public.profile_private set plan_energy = 'turbo' where user_id = %L $$, :'alice_id'),
  23514,
  null,
  'plan_energy is constrained to the fixed chip list'
);

select throws_ok(
  format($$ update public.profile_private set organize_note = repeat('x', 1001) where user_id = %L $$, :'alice_id'),
  23514,
  null,
  'organize_note is capped at 1000 characters'
);

call test_helpers.clear_authentication();

-- Bob shares Faro with Alice: life_status/goal_tags are public-within-community
-- (profiles), exactly like interests - but plan_group_size/plan_energy/organize_note
-- never leave profile_private, which stays owner-only.
call test_helpers.authenticate_as(:'bob_id'::uuid);

select is(
  (select life_status || ':' || array_to_string(goal_tags, '|') from public.profiles where user_id = :'alice_id'::uuid),
  'freelance:mi carrera|aprender algo nuevo',
  'a fellow community member reads life_status and goal_tags, same as any other public profile field'
);

select is(
  (select count(*)::int from public.profile_private where user_id = :'alice_id'::uuid),
  0,
  'plan_group_size, plan_energy and organize_note stay private to another member, same as every other profile_private column'
);

call test_helpers.clear_authentication();

select * from finish();
rollback;
