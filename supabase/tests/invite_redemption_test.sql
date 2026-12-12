-- Ticket 003 acceptance criteria: a valid invite code adds the verified
-- user to the right community; an expired or invalid code does not.
begin;
select plan(10);

select test_helpers.create_community('faro-test') as faro_id \gset
select test_helpers.create_user('inviter') as inviter_id \gset
select test_helpers.add_membership(:'faro_id'::uuid, :'inviter_id'::uuid, 'organizer');

insert into public.invites (community_id, created_by, code) values (:'faro_id'::uuid, :'inviter_id'::uuid, 'VALIDCODE');
insert into public.invites (community_id, created_by, code, expires_at) values (:'faro_id'::uuid, :'inviter_id'::uuid, 'EXPIREDCODE', now() - interval '1 hour');
insert into public.invites (community_id, created_by, code, revoked_at) values (:'faro_id'::uuid, :'inviter_id'::uuid, 'REVOKEDCODE', now());
insert into public.invites (community_id, created_by, code, max_uses, use_count) values (:'faro_id'::uuid, :'inviter_id'::uuid, 'MAXEDCODE', 1, 1);

-- get_invite_preview is callable before the member even has an account.
call test_helpers.clear_authentication();
set local role anon;

select is(
  (select is_valid from public.get_invite_preview('VALIDCODE')),
  true,
  'anon can preview a valid invite code'
);

select is(
  (select community_slug from public.get_invite_preview('VALIDCODE')),
  'faro-test',
  'the preview names the right community'
);

select is(
  (select reason::text from public.get_invite_preview('NOPE')),
  'not_found',
  'an unknown code is not_found'
);

select is(
  (select reason::text from public.get_invite_preview('EXPIREDCODE')),
  'expired',
  'an expired code previews as expired'
);

select is(
  (select reason::text from public.get_invite_preview('REVOKEDCODE')),
  'revoked',
  'a revoked code previews as revoked'
);

select is(
  (select reason::text from public.get_invite_preview('MAXEDCODE')),
  'maxed_out',
  'a code at its use limit previews as maxed_out'
);

reset role;

-- redeem_invite requires an authenticated caller and actually joins them.
select test_helpers.create_user('nuevo') as nuevo_id \gset
call test_helpers.authenticate_as(:'nuevo_id'::uuid);

select is(
  (select joined from public.redeem_invite('VALIDCODE')),
  true,
  'a valid code joins the calling member to the community'
);

select is(
  (select public.is_member_of(:'faro_id'::uuid, :'nuevo_id'::uuid)),
  true,
  'the membership row actually exists after redemption'
);

-- Redeeming again (e.g. a retry) does not double-count the use.
select public.redeem_invite('VALIDCODE');

call test_helpers.clear_authentication();

select is(
  (select use_count from public.invites where code = 'VALIDCODE'),
  1,
  'redeeming an already-joined code again does not increment use_count twice'
);

select test_helpers.create_user('tarde') as tarde_id \gset
call test_helpers.authenticate_as(:'tarde_id'::uuid);

select is(
  (select joined from public.redeem_invite('EXPIREDCODE')),
  false,
  'an expired code does not join the member'
);

call test_helpers.clear_authentication();

select * from finish();
rollback;
