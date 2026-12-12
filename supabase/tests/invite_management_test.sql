-- Ticket 005 acceptance: create_invite()/revoke_invite()/rotate_invite_link(),
-- who may call each, max uses and expiry, and that rotating a link keeps
-- existing members' access while the old code stops working.
begin;
select plan(17);

select test_helpers.create_community('faro-test') as faro_id \gset
select test_helpers.create_community('otra') as otra_id \gset

select test_helpers.create_user('admin1') as admin1_id \gset
select test_helpers.create_user('org1') as org1_id \gset
select test_helpers.create_user('member1') as member1_id \gset
select test_helpers.create_user('member2') as member2_id \gset
select test_helpers.create_user('outsider') as outsider_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'admin1_id'::uuid, 'admin');
select test_helpers.add_membership(:'faro_id'::uuid, :'org1_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'member1_id'::uuid, 'member');
select test_helpers.add_membership(:'otra_id'::uuid, :'outsider_id'::uuid, 'admin');

-- Anyone who is not a member of the community cannot create an invite for it.
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format($sql$select public.create_invite(%L, null, null)$sql$, :'faro_id'::uuid),
  'only a member of the community can create an invite for it',
  'a non-member cannot create an invite for faro'
);
call test_helpers.clear_authentication();

-- Any member - not just organizers/admins - can create their own invite link.
call test_helpers.authenticate_as(:'member1_id'::uuid);

select is(
  (select created_by from public.create_invite(:'faro_id'::uuid, null, null)),
  :'member1_id'::uuid,
  'a plain member can create their own invite link'
);

select throws_ok(
  format($sql$select public.create_invite(%L, 0, null)$sql$, :'faro_id'::uuid),
  'max_uses must be a positive number',
  'max_uses of zero is rejected'
);

select throws_ok(
  format($sql$select public.create_invite(%L, -1, null)$sql$, :'faro_id'::uuid),
  'max_uses must be a positive number',
  'a negative max_uses is rejected'
);

select public.create_invite(:'faro_id'::uuid, 1, null) as members_invite \gset

call test_helpers.clear_authentication();

-- max_uses is enforced through redeem_invite: the first redemption works,
-- the second is maxed_out.
call test_helpers.authenticate_as(:'member2_id'::uuid);
select is(
  (select joined from public.redeem_invite((:'members_invite'::public.invites).code)),
  true,
  'the first redemption of a max_uses = 1 invite joins the member'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is(
  (select reason::text from public.redeem_invite((:'members_invite'::public.invites).code)),
  'maxed_out',
  'a second redemption of the same max_uses = 1 invite is maxed_out'
);
call test_helpers.clear_authentication();

-- revoke_invite(): the creator can revoke their own invite.
call test_helpers.authenticate_as(:'member1_id'::uuid);
select public.create_invite(:'faro_id'::uuid, null, null) as own_invite \gset
select is(
  (select revoked_at is not null from public.revoke_invite((:'own_invite'::public.invites).id)),
  true,
  'a member can revoke their own invite'
);
call test_helpers.clear_authentication();

-- revoke_invite(): a different plain member cannot revoke someone else's invite.
call test_helpers.authenticate_as(:'org1_id'::uuid);
select public.create_invite(:'faro_id'::uuid, null, null) as org_invite \gset
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'member2_id'::uuid);
select throws_ok(
  format($sql$select public.revoke_invite(%L)$sql$, (:'org_invite'::public.invites).id),
  'not allowed to revoke this invite',
  'a plain member cannot revoke another member''s invite'
);
call test_helpers.clear_authentication();

-- revoke_invite(): an organizer/admin can revoke anyone's invite in their community.
call test_helpers.authenticate_as(:'member1_id'::uuid);
select public.create_invite(:'faro_id'::uuid, null, null) as member1_invite \gset
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'admin1_id'::uuid);
select is(
  (select revoked_at is not null from public.revoke_invite((:'member1_invite'::public.invites).id)),
  true,
  'an admin can revoke any member''s invite in their own community'
);
call test_helpers.clear_authentication();

-- cross-community isolation: an admin of "otra" cannot revoke/rotate an invite that belongs to "faro".
call test_helpers.authenticate_as(:'org1_id'::uuid);
select public.create_invite(:'faro_id'::uuid, null, null) as faro_invite \gset
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format($sql$select public.revoke_invite(%L)$sql$, (:'faro_invite'::public.invites).id),
  'not allowed to revoke this invite',
  'an admin of a different community cannot revoke faro''s invite'
);
select throws_ok(
  format($sql$select public.rotate_invite_link(%L)$sql$, (:'faro_invite'::public.invites).id),
  'not allowed to rotate this invite',
  'an admin of a different community cannot rotate faro''s invite'
);
call test_helpers.clear_authentication();

-- rotate_invite_link(): old code stops working, new code works, existing
-- members keep their membership either way.
call test_helpers.authenticate_as(:'org1_id'::uuid);
select public.create_invite(:'faro_id'::uuid, null, null) as rotatable_invite \gset
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'outsider_id'::uuid);
-- outsider is not yet a member of faro; join through the invite before it rotates.
select public.redeem_invite((:'rotatable_invite'::public.invites).code);
call test_helpers.clear_authentication();

select is(
  (select public.is_member_of(:'faro_id'::uuid, :'outsider_id'::uuid)),
  true,
  'the member joined faro through the invite before it was rotated'
);

call test_helpers.authenticate_as(:'org1_id'::uuid);
select public.rotate_invite_link((:'rotatable_invite'::public.invites).id) as rotated \gset
call test_helpers.clear_authentication();

select isnt(
  (:'rotated'::public.invites).code,
  (:'rotatable_invite'::public.invites).code,
  'rotating issues a different code'
);

select is(
  (select revoked_at is not null from public.invites where id = (:'rotatable_invite'::public.invites).id),
  true,
  'the old code is revoked after rotation'
);

call test_helpers.authenticate_as(:'member2_id'::uuid);
select is(
  (select reason::text from public.redeem_invite((:'rotatable_invite'::public.invites).code)),
  'revoked',
  'the old code no longer redeems'
);

select is(
  (select is_valid from public.get_invite_preview((:'rotated'::public.invites).code)),
  true,
  'the rotated code previews as valid'
);
call test_helpers.clear_authentication();

select is(
  (select public.is_member_of(:'faro_id'::uuid, :'outsider_id'::uuid)),
  true,
  'the member who joined before the rotation keeps their membership after it'
);

select * from finish();
rollback;
