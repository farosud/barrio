-- Ticket 004 acceptance criteria enforced in the schema:
--   - a brand-new member's scout switch is on and the handles/visibility
--     toggles stay private by default (ticket 002 already covers the
--     cross-member privacy side in profiles_privacy_test.sql and
--     social_links_visibility_test.sql - this file is about the new
--     ticket 004 columns);
--   - onboarding starts at the first step and resumes where it was saved;
--   - the nudge dismissal and the scout switch persist per member and are
--     never visible to anyone else.
begin;
select plan(10);

select test_helpers.create_user('alice') as alice_id \gset
select test_helpers.create_user('bob') as bob_id \gset
select test_helpers.create_community('faro-test') as faro_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'alice_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'bob_id'::uuid, 'member');

call test_helpers.authenticate_as(:'alice_id'::uuid);

select is(
  (select scout_suggestions_enabled from public.profile_private where user_id = :'alice_id'::uuid),
  true,
  'a new member''s scout switch is on by default'
);

-- P0G-11 widened the flow with 5 screens ahead of "interests" (name,
-- status, goals... - see 20261214130001_p0g11_onboarding_full.sql), so a
-- brand-new member's default step moved from 'interests' to 'name'. Every
-- value this check constraint used to allow is still allowed (checked
-- below), so a member already mid-onboarding keeps resuming exactly where
-- they were.
select is(
  (select onboarding_step from public.profile_private where user_id = :'alice_id'::uuid),
  'name',
  'a new member starts onboarding at the first step'
);

select is(
  (select onboarding_completed_at from public.profile_private where user_id = :'alice_id'::uuid),
  null::timestamptz,
  'a new member has not finished onboarding yet'
);

update public.profile_private set onboarding_step = 'socials' where user_id = :'alice_id'::uuid;

select is(
  (select onboarding_step from public.profile_private where user_id = :'alice_id'::uuid),
  'socials',
  'onboarding progress is saved - a member resumes at the saved screen'
);

select throws_ok(
  format($$ update public.profile_private set onboarding_step = 'not_a_real_step' where user_id = %L $$, :'alice_id'),
  23514,
  null,
  'onboarding_step is constrained to the known screens'
);

-- P0G-11 widened, never narrowed, the constraint: 'interests' is one of
-- the five screens this migration shipped before (ticket 004), and
-- 'picks' is one of the two new screens after screen 9 - both still work.
update public.profile_private set onboarding_step = 'interests' where user_id = :'alice_id'::uuid;

select is(
  (select onboarding_step from public.profile_private where user_id = :'alice_id'::uuid),
  'interests',
  'a pre-existing step name from before P0G-11 still resumes correctly'
);

update public.profile_private set onboarding_step = 'picks' where user_id = :'alice_id'::uuid;

select is(
  (select onboarding_step from public.profile_private where user_id = :'alice_id'::uuid),
  'picks',
  'the new first-week-picks step is a valid onboarding_step'
);

update public.profile_private set onboarding_step = 'done', onboarding_completed_at = now()
  where user_id = :'alice_id'::uuid;

select isnt(
  (select onboarding_completed_at from public.profile_private where user_id = :'alice_id'::uuid),
  null::timestamptz,
  'finishing onboarding sets onboarding_completed_at'
);

update public.profile_private set
  x_handle = 'alicex',
  socials_nudge_dismissed_at = now()
where user_id = :'alice_id'::uuid;

select isnt(
  (select socials_nudge_dismissed_at from public.profile_private where user_id = :'alice_id'::uuid),
  null::timestamptz,
  'dismissing the socials nudge is saved per member'
);

call test_helpers.clear_authentication();

-- Everything this ticket added lives in profile_private, so it inherits
-- ticket 002's "read own row only" policy - another member sees none of it.
call test_helpers.authenticate_as(:'bob_id'::uuid);

select is(
  (select count(*)::int from public.profile_private where user_id = :'alice_id'::uuid),
  0,
  'onboarding progress, city and the nudge dismissal stay private to another member'
);

call test_helpers.clear_authentication();

select * from finish();
rollback;
