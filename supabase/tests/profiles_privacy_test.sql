-- Ticket 002 acceptance criteria: private profile fields stay private, and
-- a member of one community cannot read another member's private profile
-- fields - or, for profile_private, read them at all unless they own them.
begin;
select plan(9);

select test_helpers.create_user('alice') as alice_id \gset
select test_helpers.create_user('bob') as bob_id \gset
select test_helpers.create_user('carla') as carla_id \gset
select test_helpers.create_community('faro-test') as faro_id \gset
select test_helpers.create_community('otra') as otra_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'alice_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'bob_id'::uuid, 'member');
select test_helpers.add_membership(:'otra_id'::uuid, :'carla_id'::uuid, 'member');

update public.profiles set display_name = 'Bob' where user_id = :'bob_id'::uuid;
update public.profile_private set
  zones = array['palermo'],
  agent_summary = 'le gusta correr y cocinar',
  scout_suggestions_enabled = false
where user_id = :'bob_id'::uuid;

insert into public.blocks (blocker_id, blocked_id) values (:'bob_id'::uuid, :'alice_id'::uuid);

-- Bob can always read his own private fields.
call test_helpers.authenticate_as(:'bob_id'::uuid);

select is(
  (select zones from public.profile_private where user_id = :'bob_id'::uuid),
  array['palermo'],
  'bob reads his own private profile fields'
);

call test_helpers.clear_authentication();

-- Alice (shares Faro with Bob, but is blocked by him): sees nothing private,
-- and - because of the block - nothing public either.
call test_helpers.authenticate_as(:'alice_id'::uuid);

select is(
  (select count(*)::int from public.profile_private where user_id = :'bob_id'::uuid),
  0,
  'alice cannot read any row of profile_private for another member'
);

select is(
  (select count(*)::int from public.profiles where user_id = :'bob_id'::uuid),
  0,
  'a block hides even public profile fields, in both directions'
);

call test_helpers.clear_authentication();

-- Carla (no shared community with Bob, no block): sees nothing at all.
call test_helpers.authenticate_as(:'carla_id'::uuid);

select is(
  (select count(*)::int from public.profiles where user_id = :'bob_id'::uuid),
  0,
  'a member outside the community cannot read public profile fields either'
);

select is(
  (select count(*)::int from public.profile_private where user_id = :'bob_id'::uuid),
  0,
  'a member outside the community cannot read private profile fields'
);

call test_helpers.clear_authentication();

-- Remove the block: a fellow member can now see Bob's public fields, but
-- never his private ones.
delete from public.blocks where blocker_id = :'bob_id'::uuid and blocked_id = :'alice_id'::uuid;

call test_helpers.authenticate_as(:'alice_id'::uuid);

select is(
  (select display_name from public.profiles where user_id = :'bob_id'::uuid),
  'Bob',
  'without a block, a fellow community member reads public profile fields'
);

select is(
  (select count(*)::int from public.profile_private where user_id = :'bob_id'::uuid),
  0,
  'even without a block, a fellow member still cannot read private profile fields'
);

select is(
  (select x_handle from public.get_visible_social_links(:'bob_id'::uuid)),
  null::text,
  'private fields stay private even through a function: no handle is visible before any toggle is on'
);

call test_helpers.clear_authentication();

-- profile_private can never be updated by anyone but its owner.
call test_helpers.authenticate_as(:'alice_id'::uuid);

update public.profile_private set scout_suggestions_enabled = true where user_id = :'bob_id'::uuid;

call test_helpers.clear_authentication();

select is(
  (select scout_suggestions_enabled from public.profile_private where user_id = :'bob_id'::uuid),
  false,
  'alice cannot flip another member''s private scout switch'
);

select * from finish();
rollback;
