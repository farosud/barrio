-- Ticket 017: create_community() - the one atomic write from the wizard's
-- five answers to a community, join_public_community() - access mode
-- enforcement without an invite, create_organizer_invite() and the
-- redeem_invite() change (ticket 017: an invite's role is only honored
-- while its creator is currently an admin). Unique fixture slugs
-- (faro-test-017, faro-test-017-b, ...) - never the real seeded 'faro' or
-- the shared 'faro-test'.
begin;
select plan(45);

select test_helpers.create_user('creator017') as creator_id \gset
select test_helpers.create_user('unverified017') as unverified_id \gset
select test_helpers.create_user('member017a') as member_a_id \gset
select test_helpers.create_user('member017b') as member_b_id \gset
select test_helpers.create_user('member017c') as member_c_id \gset
select test_helpers.create_user('outsider017') as outsider_id \gset

update public.users set email_verified_at = now()
  where id in (:'creator_id'::uuid, :'member_a_id'::uuid, :'member_b_id'::uuid, :'member_c_id'::uuid, :'outsider_id'::uuid);
-- unverified017 stays unverified on purpose.

-- An unverified caller cannot create a community at all.
call test_helpers.authenticate_as(:'unverified_id'::uuid);
select throws_ok(
  $sql$select public.create_community(p_name => 'intento sin verificar', p_slug => 'faro-test-017-unverified',
    p_accent_key => 'sunset', p_cover_key => 'sunset', p_access_mode => 'invite_only', p_rules => null, p_organizer_invites => 0)$sql$,
  'only a verified member can create a community',
  'an unverified member cannot create a community'
);
call test_helpers.clear_authentication();

-- A verified member creates a community with 2 organizer invites and becomes its admin.
call test_helpers.authenticate_as(:'creator_id'::uuid);
select * from public.create_community(
  p_name => 'faro test 017', p_slug => 'faro-test-017', p_accent_key => 'sunset', p_cover_key => 'sunset',
  p_access_mode => 'invite_only', p_rules => 'respeto', p_organizer_invites => 2
) \gset c1_
call test_helpers.clear_authentication();

select isnt(:'c1_community_id'::uuid, null::uuid, 'create_community returns a new community id');
select is(:'c1_community_slug'::text, 'faro-test-017'::text, 'create_community returns the slug');

select is(
  (select access_mode::text from public.communities where id = :'c1_community_id'::uuid),
  'invite_only',
  'the community is stored with the chosen access mode'
);
select is(
  (select created_by from public.communities where id = :'c1_community_id'::uuid),
  :'creator_id'::uuid,
  'the community records its creator'
);

select is(
  (select role::text from public.memberships where community_id = :'c1_community_id'::uuid and user_id = :'creator_id'::uuid),
  'admin',
  'the creator becomes admin of the new community'
);

select is(
  (select count(*)::int from public.invites where community_id = :'c1_community_id'::uuid and role = 'member'),
  1,
  'exactly one member invite link is created'
);
select is(
  (select max_uses from public.invites where community_id = :'c1_community_id'::uuid and role = 'member'),
  null,
  'the member invite link has no max_uses'
);
select is(
  (select expires_at from public.invites where community_id = :'c1_community_id'::uuid and role = 'member'),
  null,
  'the member invite link has no expiry'
);

select is(
  (select count(*)::int from public.invites where community_id = :'c1_community_id'::uuid and role = 'organizer'),
  2,
  'exactly p_organizer_invites organizer invite links are created'
);
select is(
  (select count(*)::int from public.invites where community_id = :'c1_community_id'::uuid and role = 'organizer' and max_uses = 1),
  2,
  'every organizer invite link is single-use'
);
select is(
  (select bool_and(expires_at between now() + interval '13 days' and now() + interval '15 days')
     from public.invites where community_id = :'c1_community_id'::uuid and role = 'organizer'),
  true,
  'every organizer invite link expires in about 14 days'
);

-- Redeeming the member invite joins as a plain member.
call test_helpers.authenticate_as(:'member_a_id'::uuid);
select is(
  (select joined from public.redeem_invite(:'c1_member_invite_code')),
  true,
  'the member invite link can be redeemed'
);
select is(
  (select role::text from public.memberships where community_id = :'c1_community_id'::uuid and user_id = :'member_a_id'::uuid),
  'member',
  'redeeming the member invite link joins as member'
);
call test_helpers.clear_authentication();

-- Redeeming an organizer invite while its creator (the community's admin)
-- is still admin joins as organizer.
select (:'c1_organizer_invite_codes'::text[])[1] as org_code_1 \gset
select (:'c1_organizer_invite_codes'::text[])[2] as org_code_2 \gset

call test_helpers.authenticate_as(:'member_b_id'::uuid);
select public.redeem_invite(:'org_code_1');
select is(
  (select role::text from public.memberships where community_id = :'c1_community_id'::uuid and user_id = :'member_b_id'::uuid),
  'organizer',
  'redeeming an organizer invite while its creator is still admin joins as organizer'
);
call test_helpers.clear_authentication();

-- Demote the creator (promote member_a to admin first, since the last
-- admin of a community can never be demoted through change_member_role -
-- a direct membership update here is test setup, not something the app
-- itself does).
update public.memberships set role = 'admin' where community_id = :'c1_community_id'::uuid and user_id = :'member_a_id'::uuid;

call test_helpers.authenticate_as(:'member_a_id'::uuid);
select public.change_member_role(:'c1_community_id'::uuid, :'creator_id'::uuid, 'member', 'demoted for ticket 017 test coverage');
call test_helpers.clear_authentication();

select is(
  (select role::text from public.memberships where community_id = :'c1_community_id'::uuid and user_id = :'creator_id'::uuid),
  'member',
  'the creator was demoted to plain member'
);

-- The second organizer invite was created while its creator was still
-- admin, but redeem_invite checks the creator's *current* role - the
-- creator is no longer admin, so this now joins as a plain member.
call test_helpers.authenticate_as(:'member_c_id'::uuid);
select public.redeem_invite(:'org_code_2');
select is(
  (select role::text from public.memberships where community_id = :'c1_community_id'::uuid and user_id = :'member_c_id'::uuid),
  'member',
  'an organizer invite whose creator is no longer admin joins as a plain member instead'
);
call test_helpers.clear_authentication();

-- member_a is still admin here (promoted above purely to demote the
-- creator) - demote them back to plain member first, so the invite
-- below is genuinely created by someone who is never an admin.
update public.memberships set role = 'member' where community_id = :'c1_community_id'::uuid and user_id = :'member_a_id'::uuid;

-- A directly-inserted invite with role = 'organizer', created by a plain
-- member (never an admin), also joins as a plain member - the admin
-- check is on the invite's creator, regardless of how the invite was
-- made (create_community(), create_organizer_invite(), or otherwise).
insert into public.invites (community_id, created_by, code, role)
  values (:'c1_community_id'::uuid, :'member_a_id'::uuid, 'FARO017-MEMBER-MADE', 'organizer');

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select public.redeem_invite('FARO017-MEMBER-MADE');
select is(
  (select role::text from public.memberships where community_id = :'c1_community_id'::uuid and user_id = :'outsider_id'::uuid),
  'member',
  'an organizer-role invite created by a non-admin always joins as a plain member'
);
call test_helpers.clear_authentication();

-- create_organizer_invite(): admin only.
call test_helpers.authenticate_as(:'member_b_id'::uuid);
select throws_ok(
  format($sql$select public.create_organizer_invite(%L)$sql$, :'c1_community_id'::uuid),
  'only an admin can create an organizer invite',
  'a plain member cannot call create_organizer_invite'
);
call test_helpers.clear_authentication();

-- member_c was never promoted; promote them to admin to exercise the happy path.
update public.memberships set role = 'admin' where community_id = :'c1_community_id'::uuid and user_id = :'member_c_id'::uuid;
call test_helpers.authenticate_as(:'member_c_id'::uuid);
select is(
  (select role::text from public.create_organizer_invite(:'c1_community_id'::uuid)),
  'organizer',
  'an admin can create a fresh organizer invite'
);
call test_helpers.clear_authentication();

-- Slug uniqueness: the same slug cannot be used twice.
call test_helpers.authenticate_as(:'member_a_id'::uuid);
select throws_ok(
  $sql$select public.create_community(p_name => 'otra', p_slug => 'faro-test-017', p_accent_key => 'ocean',
    p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0)$sql$,
  'slug_taken',
  'a duplicate slug is refused'
);

-- Invalid slug formats are refused.
select throws_ok(
  $sql$select public.create_community(p_name => 'muy corto', p_slug => 'ab', p_accent_key => 'ocean',
    p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0)$sql$,
  'slug does not match the required format',
  'a too-short slug is refused'
);
select throws_ok(
  $sql$select public.create_community(p_name => 'mayusculas', p_slug => 'FaroTest', p_accent_key => 'ocean',
    p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0)$sql$,
  'slug does not match the required format',
  'an uppercase slug is refused'
);
select throws_ok(
  $sql$select public.create_community(p_name => 'doble guion', p_slug => 'fa--ro', p_accent_key => 'ocean',
    p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0)$sql$,
  'slug does not match the required format',
  'a slug with a double hyphen is refused'
);

-- A reserved slug is refused.
select throws_ok(
  $sql$select public.create_community(p_name => 'reservado', p_slug => 'admin', p_accent_key => 'ocean',
    p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0)$sql$,
  'slug is reserved',
  'a reserved slug is refused'
);

-- Palette keys must come from the fixed list.
select throws_ok(
  $sql$select public.create_community(p_name => 'color invalido', p_slug => 'faro-test-017-b', p_accent_key => 'neon',
    p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0)$sql$,
  'accent_key must be one of the curated palette keys',
  'an accent_key outside the curated palette is refused'
);

-- The organizer invite count must be between 0 and 5.
select throws_ok(
  $sql$select public.create_community(p_name => 'demasiados organizadores', p_slug => 'faro-test-017-c', p_accent_key => 'ocean',
    p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 6)$sql$,
  'organizer invite count must be between 0 and 5',
  'more than 5 organizer invites is refused'
);
select throws_ok(
  $sql$select public.create_community(p_name => 'organizadores negativos', p_slug => 'faro-test-017-d', p_accent_key => 'ocean',
    p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => -1)$sql$,
  'organizer invite count must be between 0 and 5',
  'a negative organizer invite count is refused'
);

-- The name must be 2 to 60 characters.
select throws_ok(
  $sql$select public.create_community(p_name => 'a', p_slug => 'faro-test-017-e', p_accent_key => 'ocean',
    p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0)$sql$,
  'name must be between 2 and 60 characters',
  'a one-character name is refused'
);

-- Rules text has the same 2000-character cap as the table's own check constraint.
select throws_ok(
  format(
    $sql$select public.create_community(p_name => 'reglas largas', p_slug => 'faro-test-017-f', p_accent_key => 'ocean',
      p_cover_key => 'ocean', p_access_mode => 'public', p_rules => %L, p_organizer_invites => 0)$sql$,
    repeat('x', 2001)
  ),
  'rules must be 2000 characters or fewer',
  'rules over 2000 characters are refused'
);
call test_helpers.clear_authentication();

-- A member can create at most 5 communities.
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select public.create_community(p_name => 'cap uno', p_slug => 'faro-test-017-cap1', p_accent_key => 'ocean', p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0);
select public.create_community(p_name => 'cap dos', p_slug => 'faro-test-017-cap2', p_accent_key => 'ocean', p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0);
select public.create_community(p_name => 'cap tres', p_slug => 'faro-test-017-cap3', p_accent_key => 'ocean', p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0);
select public.create_community(p_name => 'cap cuatro', p_slug => 'faro-test-017-cap4', p_accent_key => 'ocean', p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0);
select public.create_community(p_name => 'cap cinco', p_slug => 'faro-test-017-cap5', p_accent_key => 'ocean', p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0);
select throws_ok(
  $sql$select public.create_community(p_name => 'cap seis', p_slug => 'faro-test-017-cap6', p_accent_key => 'ocean',
    p_cover_key => 'ocean', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0)$sql$,
  'a member can create at most 5 communities',
  'a 6th community by the same creator is refused'
);
call test_helpers.clear_authentication();

-- Access mode enforcement via join_public_community(), for all 3 modes.
call test_helpers.authenticate_as(:'creator_id'::uuid);
select * from public.create_community(p_name => 'publica 017', p_slug => 'faro-test-017-public', p_accent_key => 'mint', p_cover_key => 'mint', p_access_mode => 'public', p_rules => null, p_organizer_invites => 0) \gset pub_
select * from public.create_community(p_name => 'solicitud 017', p_slug => 'faro-test-017-request', p_accent_key => 'mint', p_cover_key => 'mint', p_access_mode => 'request', p_rules => null, p_organizer_invites => 0) \gset req_
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'member_a_id'::uuid);
select is(
  (select joined from public.join_public_community('faro-test-017-public')),
  true,
  'joining a public community without an invite succeeds'
);
select is(
  (select role::text from public.memberships where community_id = :'pub_community_id'::uuid and user_id = :'member_a_id'::uuid),
  'member',
  'joining a public community gives the plain member role'
);

select is(
  (select outcome from public.join_public_community('faro-test-017-request')),
  'request_required',
  'joining a request community without an invite reports that a request is needed'
);
select is(
  (select public.is_member_of(:'req_community_id'::uuid, :'member_a_id'::uuid)),
  false,
  'joining a request community without an invite never creates a membership'
);

select is(
  (select outcome from public.join_public_community('faro-test-017')),
  'invite_only',
  'joining an invite-only community without an invite is refused'
);
select is(
  (select public.is_member_of(:'c1_community_id'::uuid, :'member_a_id'::uuid)),
  true,
  'member_a joining invite_only through the earlier invite redemption is untouched by the refused join attempt'
);

select is(
  (select outcome from public.join_public_community('no-such-community-017')),
  'not_found',
  'joining an unknown slug reports not_found'
);
call test_helpers.clear_authentication();

-- community_slug_available(): format, reserved, availability and the authenticated-only gate.
select is(public.community_slug_available('faro-test-017'), false, 'with no authenticated caller, community_slug_available is false even for a bad reason');

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is(public.community_slug_available('faro-test-017'), false, 'a taken slug is not available');
select is(public.community_slug_available('ab'), false, 'a badly formatted slug is not available');
select is(public.community_slug_available('admin'), false, 'a reserved slug is not available');
select is(public.community_slug_available('faro-test-017-fresh-slug'), true, 'a fresh, well-formed, unreserved slug is available');
call test_helpers.clear_authentication();

-- RLS: a non-member cannot read the community, its rules, or its invites.
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is(
  (select count(*)::int from public.communities where id = :'req_community_id'::uuid),
  0,
  'a non-member cannot read a community they do not belong to'
);
select is(
  (select count(*)::int from public.invites where community_id = :'req_community_id'::uuid),
  0,
  'a non-member cannot read another community''s invites'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
