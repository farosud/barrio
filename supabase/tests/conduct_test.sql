-- Ticket 016: code of conduct acceptance - the sign-up metadata path
-- (handle_new_auth_user), the retroactive accept_conduct() RPC, and
-- redeem_invite() carrying acceptance onto a new membership row. Unique
-- fixture slug ('faro-test-016'), never 'faro' or 'faro-test'.
begin;
select plan(12);

select test_helpers.create_community('faro-test-016') as faro_id \gset

-- handle_new_auth_user(): a sign-up whose metadata says conduct_accepted
-- stamps users.conduct_accepted_at/conduct_version immediately - same
-- mechanism as is_adult_confirmed, mirrored in
-- lib/auth/actions.ts's signUpAction. Inserted directly (not via
-- test_helpers.create_user(), which always passes '{}'::jsonb) so this
-- test can control the metadata itself.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
) values (
  '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
  'conduct-accepted@example.test', '',
  now(), '{}'::jsonb, jsonb_build_object('is_adult_confirmed', true, 'conduct_accepted', true, 'conduct_version', '2026-12-13'),
  now(), now()
)
returning id as accepted_user_id \gset

select is(
  (select conduct_version from public.users where id = :'accepted_user_id'::uuid),
  '2026-12-13',
  'a sign-up with conduct_accepted=true in its metadata stamps conduct_version'
);
select isnt(
  (select conduct_accepted_at from public.users where id = :'accepted_user_id'::uuid),
  null,
  'and stamps conduct_accepted_at'
);

-- A plain test_helpers.create_user() (empty metadata) never accepts anything -
-- this is the "existing member, pre-ticket" shape the retroactive gate exists for.
select test_helpers.create_user('conduct-legacy') as legacy_id \gset

select is(
  (select conduct_accepted_at from public.users where id = :'legacy_id'::uuid),
  null,
  'a member created with no conduct metadata has not accepted anything'
);

select test_helpers.add_membership(:'faro_id'::uuid, :'legacy_id'::uuid, 'member');

select is(
  (select conduct_accepted_at from public.memberships where community_id = :'faro_id'::uuid and user_id = :'legacy_id'::uuid),
  null,
  'their membership (inserted directly, not through redeem_invite) also has no acceptance'
);

-- accept_conduct(): the retroactive path at /conducta. Stamps the
-- member-level record and backfills the membership above.
select throws_ok(
  $sql$select public.accept_conduct('2026-12-13')$sql$,
  'accept_conduct requires an authenticated caller',
  'accept_conduct refuses an unauthenticated call'
);

call test_helpers.authenticate_as(:'legacy_id'::uuid);
select lives_ok(
  $sql$select public.accept_conduct('2026-12-13')$sql$,
  'a legacy member can accept the code of conduct'
);
call test_helpers.clear_authentication();

select isnt(
  (select conduct_accepted_at from public.users where id = :'legacy_id'::uuid),
  null,
  'accept_conduct() stamped users.conduct_accepted_at'
);
select is(
  (select conduct_version from public.users where id = :'legacy_id'::uuid),
  '2026-12-13',
  'and users.conduct_version'
);
select isnt(
  (select conduct_accepted_at from public.memberships where community_id = :'faro_id'::uuid and user_id = :'legacy_id'::uuid),
  null,
  'accept_conduct() backfilled the existing membership row too'
);

-- accept_conduct() never re-stamps a membership that already has an
-- acceptance timestamp (idempotent, does not overwrite an older date
-- with "now").
select test_helpers.create_community('faro-test-016-second') as second_faro_id \gset
select test_helpers.add_membership(:'second_faro_id'::uuid, :'legacy_id'::uuid, 'member');
update public.memberships set conduct_accepted_at = '2020-01-01'::timestamptz
  where community_id = :'second_faro_id'::uuid and user_id = :'legacy_id'::uuid;

call test_helpers.authenticate_as(:'legacy_id'::uuid);
select public.accept_conduct('2026-12-13');
call test_helpers.clear_authentication();

select is(
  (select conduct_accepted_at from public.memberships where community_id = :'second_faro_id'::uuid and user_id = :'legacy_id'::uuid),
  '2020-01-01'::timestamptz,
  'accept_conduct() does not overwrite a membership that already has an acceptance timestamp'
);

-- redeem_invite(): a new membership carries the caller's own
-- users.conduct_accepted_at (set above for legacy_id).
select test_helpers.create_user('conduct-redeemer') as redeemer_id \gset
insert into public.invites (community_id, created_by, code) values (:'faro_id'::uuid, :'accepted_user_id'::uuid, 'CONDUCT-TEST-VALID');

call test_helpers.authenticate_as(:'accepted_user_id'::uuid);
select public.redeem_invite('CONDUCT-TEST-VALID');
call test_helpers.clear_authentication();

select isnt(
  (select conduct_accepted_at from public.memberships where community_id = :'faro_id'::uuid and user_id = :'accepted_user_id'::uuid),
  null,
  'redeem_invite() carries the caller''s own conduct acceptance onto the new membership'
);

-- A caller who never accepted gets a membership with no acceptance either -
-- redeem_invite() does not invent one.
insert into public.invites (community_id, created_by, code) values (:'faro_id'::uuid, :'accepted_user_id'::uuid, 'CONDUCT-TEST-VALID-2');

call test_helpers.authenticate_as(:'redeemer_id'::uuid);
select public.redeem_invite('CONDUCT-TEST-VALID-2');
call test_helpers.clear_authentication();

select is(
  (select conduct_accepted_at from public.memberships where community_id = :'faro_id'::uuid and user_id = :'redeemer_id'::uuid),
  null,
  'redeem_invite() never invents an acceptance for a caller who has not accepted'
);

select * from finish();
rollback;
