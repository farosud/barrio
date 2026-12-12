-- Ticket 004 scope, enforced in ticket 002's schema: X/GitHub/LinkedIn
-- handles are private by default and only visible to another member once
-- their own visibility toggle is on, and never across a block.
begin;
select plan(5);

select test_helpers.create_user('alice') as alice_id \gset
select test_helpers.create_user('bob') as bob_id \gset
select test_helpers.create_user('carla') as carla_id \gset
select test_helpers.create_community('faro-test') as faro_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'alice_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'bob_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'carla_id'::uuid, 'member');

update public.profile_private set
  x_handle = 'alicex',
  github_handle = 'alicehub',
  linkedin_handle = 'alicelinked',
  x_visible = true,
  github_visible = false
where user_id = :'alice_id'::uuid;

insert into public.blocks (blocker_id, blocked_id) values (:'alice_id'::uuid, :'carla_id'::uuid);

call test_helpers.authenticate_as(:'bob_id'::uuid);

select is(
  (select x_handle from public.get_visible_social_links(:'alice_id'::uuid)),
  'alicex',
  'a fellow member sees a handle once its visibility toggle is on'
);

select is(
  (select github_handle from public.get_visible_social_links(:'alice_id'::uuid)),
  null::text,
  'a fellow member does not see a handle whose visibility toggle is off'
);

select is(
  (select linkedin_handle from public.get_visible_social_links(:'alice_id'::uuid)),
  null::text,
  'linkedin was never toggled on and defaults to hidden'
);

call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'carla_id'::uuid);

select is(
  (select count(*)::int from public.get_visible_social_links(:'alice_id'::uuid) where x_handle is not null),
  0,
  'a block hides an otherwise-visible handle too'
);

call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'alice_id'::uuid);

select is(
  (select x_handle from public.get_visible_social_links(:'alice_id'::uuid)),
  'alicex',
  'the owner always sees their own handle regardless of the toggle'
);

call test_helpers.clear_authentication();

select * from finish();
rollback;
