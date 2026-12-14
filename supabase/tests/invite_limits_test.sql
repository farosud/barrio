-- P0 gap: invite limits per month (spec 3.5's "full action matrix", row
-- "invite people"). member: 5 joins/month through their own links,
-- trusted_host: 20, organizer/admin unlimited; counted as people who
-- actually join (new memberships), not links created; the calendar month
-- boundary is the community's own time zone, not UTC; a per-community
-- toggle can turn enforcement off entirely. Fixture slugs
-- 'invlimits-test', 'invlimits-tz-mendoza', 'invlimits-tz-kiritimati',
-- 'invlimits-public-test'.
begin;
select plan(27);

-- Grants: the quota lookup is member-callable, the toggle is member-
-- callable (it checks admin inside), the counting helper is internal only.
select is(has_function_privilege('anon', 'public.get_monthly_invite_quota(uuid)', 'execute'), false, 'anon cannot execute get_monthly_invite_quota');
select is(has_function_privilege('authenticated', 'public.get_monthly_invite_quota(uuid)', 'execute'), true, 'members can execute get_monthly_invite_quota');
select is(has_function_privilege('anon', 'public.count_monthly_invite_joins(uuid, uuid, timestamptz)', 'execute'), false, 'anon cannot execute count_monthly_invite_joins');
select is(has_function_privilege('authenticated', 'public.count_monthly_invite_joins(uuid, uuid, timestamptz)', 'execute'), false, 'members cannot execute count_monthly_invite_joins directly - it is an internal helper');
select is(has_function_privilege('anon', 'public.set_invite_limits_enabled(uuid, boolean)', 'execute'), false, 'anon cannot execute set_invite_limits_enabled');
select is(has_function_privilege('authenticated', 'public.set_invite_limits_enabled(uuid, boolean)', 'execute'), true, 'members can execute set_invite_limits_enabled (it checks admin inside)');

select test_helpers.create_community('invlimits-test') as c_id \gset
select test_helpers.create_user('inv-member') as member_id \gset
select test_helpers.create_user('inv-trusted') as trusted_id \gset
select test_helpers.create_user('inv-organizer') as organizer_id \gset
select test_helpers.create_user('inv-admin') as admin_id \gset
select test_helpers.create_user('inv-other') as other_id \gset
select test_helpers.add_membership(:'c_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'trusted_id'::uuid, 'trusted_host');
select test_helpers.add_membership(:'c_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'c_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'c_id'::uuid, :'other_id'::uuid, 'member');

insert into public.invites (community_id, created_by, code) values (:'c_id'::uuid, :'member_id'::uuid, 'MEMBERLINK1');
insert into public.invites (community_id, created_by, code) values (:'c_id'::uuid, :'member_id'::uuid, 'MEMBERLINK2');
insert into public.invites (community_id, created_by, code) values (:'c_id'::uuid, :'other_id'::uuid, 'OTHERLINK');

-- Counting: joins via two different links from the same inviter count together.
select test_helpers.create_user('inv-join1') as j1 \gset
call test_helpers.authenticate_as(:'j1'::uuid);
select public.redeem_invite('MEMBERLINK1');
call test_helpers.clear_authentication();

select test_helpers.create_user('inv-join2') as j2 \gset
call test_helpers.authenticate_as(:'j2'::uuid);
select public.redeem_invite('MEMBERLINK2');
call test_helpers.clear_authentication();

select is(
  public.count_monthly_invite_joins(:'c_id'::uuid, :'member_id'::uuid, now()),
  2,
  'joins via two different links from the same inviter count together'
);

-- Counting: another inviter's link does not count toward this inviter's total.
select test_helpers.create_user('inv-join3') as j3 \gset
call test_helpers.authenticate_as(:'j3'::uuid);
select public.redeem_invite('OTHERLINK');
call test_helpers.clear_authentication();

select is(
  public.count_monthly_invite_joins(:'c_id'::uuid, :'member_id'::uuid, now()),
  2,
  'another inviter''s link does not add to this inviter''s total'
);
select is(
  public.count_monthly_invite_joins(:'c_id'::uuid, :'other_id'::uuid, now()),
  1,
  'the other inviter has their own separate count'
);

-- Cap enforcement: a member's 5th join succeeds, the 6th is refused.
-- member_id already has 2 real joins (above); pad to 4 directly (same
-- shape redeem_invite itself would have written) so the test only needs
-- to exercise the real boundary through redeem_invite itself.
insert into public.memberships (community_id, user_id, role, joined_via_invite_id)
select :'c_id'::uuid, test_helpers.create_user('inv-member-pad-' || gs), 'member', (select id from public.invites where code = 'MEMBERLINK1')
from generate_series(1, 2) as gs;

select is(
  public.count_monthly_invite_joins(:'c_id'::uuid, :'member_id'::uuid, now()),
  4,
  'padded to 4 joins for the cap boundary test'
);

select test_helpers.create_user('inv-join5') as j5 \gset
call test_helpers.authenticate_as(:'j5'::uuid);
select is((select joined from public.redeem_invite('MEMBERLINK1')), true, 'the 5th join via a member succeeds (the cap is 5)');
call test_helpers.clear_authentication();

select test_helpers.create_user('inv-join6') as j6 \gset
call test_helpers.authenticate_as(:'j6'::uuid);
select is((select joined from public.redeem_invite('MEMBERLINK1')), false, 'the 6th join via that member is refused');
select is((select reason::text from public.redeem_invite('MEMBERLINK1')), 'inviter_capped', 'with the new inviter_capped reason');
call test_helpers.clear_authentication();

select is(
  public.is_member_of(:'c_id'::uuid, :'j6'::uuid),
  false,
  'a refused join never creates a membership'
);

-- Cap enforcement: a trusted host's 20th join succeeds, the 21st is refused.
insert into public.invites (community_id, created_by, code) values (:'c_id'::uuid, :'trusted_id'::uuid, 'TRUSTEDLINK');
insert into public.memberships (community_id, user_id, role, joined_via_invite_id)
select :'c_id'::uuid, test_helpers.create_user('inv-trusted-pad-' || gs), 'member', (select id from public.invites where code = 'TRUSTEDLINK')
from generate_series(1, 19) as gs;

select test_helpers.create_user('inv-trusted-join20') as t20 \gset
call test_helpers.authenticate_as(:'t20'::uuid);
select is((select joined from public.redeem_invite('TRUSTEDLINK')), true, 'a trusted host''s 20th join succeeds (the cap is 20)');
call test_helpers.clear_authentication();

select test_helpers.create_user('inv-trusted-join21') as t21 \gset
call test_helpers.authenticate_as(:'t21'::uuid);
select is((select joined from public.redeem_invite('TRUSTEDLINK')), false, 'a trusted host''s 21st join is refused');
call test_helpers.clear_authentication();

-- The invites-page quota, read as the trusted host themselves, right at the cap.
call test_helpers.authenticate_as(:'trusted_id'::uuid);
select is((select monthly_limit from public.get_monthly_invite_quota(:'c_id'::uuid)), 20, 'quota: a trusted host''s monthly limit is 20');
select is((select used from public.get_monthly_invite_quota(:'c_id'::uuid)), 20, 'quota: used reflects the 20 joins through their links');
select is((select remaining from public.get_monthly_invite_quota(:'c_id'::uuid)), 0, 'quota: remaining never goes negative - 0, not -1, once at the cap');
call test_helpers.clear_authentication();

-- Organizers and admins are never capped, no matter how many people already joined through them.
insert into public.invites (community_id, created_by, code) values (:'c_id'::uuid, :'organizer_id'::uuid, 'ORGLINK');
insert into public.memberships (community_id, user_id, role, joined_via_invite_id)
select :'c_id'::uuid, test_helpers.create_user('inv-org-pad-' || gs), 'member', (select id from public.invites where code = 'ORGLINK')
from generate_series(1, 25) as gs;

select test_helpers.create_user('inv-org-join') as orgjoin \gset
call test_helpers.authenticate_as(:'orgjoin'::uuid);
select is((select joined from public.redeem_invite('ORGLINK')), true, 'an organizer is never capped, even after 25 prior joins');
call test_helpers.clear_authentication();

insert into public.invites (community_id, created_by, code) values (:'c_id'::uuid, :'admin_id'::uuid, 'ADMINLINK');
insert into public.memberships (community_id, user_id, role, joined_via_invite_id)
select :'c_id'::uuid, test_helpers.create_user('inv-admin-pad-' || gs), 'member', (select id from public.invites where code = 'ADMINLINK')
from generate_series(1, 25) as gs;

select test_helpers.create_user('inv-admin-join') as adminjoin \gset
call test_helpers.authenticate_as(:'adminjoin'::uuid);
select is((select joined from public.redeem_invite('ADMINLINK')), true, 'an admin is never capped, even after 25 prior joins');
call test_helpers.clear_authentication();

-- The toggle: turning invite_limits_enabled off disables enforcement
-- entirely, even for a member already over the normal cap (member_id, from
-- the 6th-join test above).
update public.communities set invite_limits_enabled = false where id = :'c_id'::uuid;

select test_helpers.create_user('inv-join-toggle') as j7 \gset
call test_helpers.authenticate_as(:'j7'::uuid);
select is(
  (select joined from public.redeem_invite('MEMBERLINK1')),
  true,
  'invite_limits_enabled = false lets a join through even over the normal cap'
);
call test_helpers.clear_authentication();

-- join_public_community() (ticket 017, no invite code) never attributes a
-- join to an inviter, and so is never subject to the cap.
select test_helpers.create_community('invlimits-public-test') as cpub_id \gset
update public.communities set access_mode = 'public' where id = :'cpub_id'::uuid;

select test_helpers.create_user('inv-pub-join') as pubjoin \gset
update public.users set email_verified_at = now() where id = :'pubjoin'::uuid;
call test_helpers.authenticate_as(:'pubjoin'::uuid);
select public.join_public_community('invlimits-public-test');
call test_helpers.clear_authentication();

select is(
  (select joined_via_invite_id from public.memberships where community_id = :'cpub_id'::uuid and user_id = :'pubjoin'::uuid),
  null,
  'join_public_community leaves joined_via_invite_id null - there is no inviter to attribute the join to'
);

-- Calendar-month boundary: read in the community's own time zone, not UTC.
-- Mendoza (UTC-3, behind UTC): 23:30 local on the last day of November is
-- already 02:30 UTC on 1 December - still November locally.
select test_helpers.create_community('invlimits-tz-mendoza') as tzm_id \gset
select test_helpers.create_user('inv-tz-mendoza-inviter') as tzm_inviter \gset
select test_helpers.add_membership(:'tzm_id'::uuid, :'tzm_inviter'::uuid, 'member');
select test_helpers.create_user('inv-tz-mendoza-joiner') as tzm_joiner \gset
insert into public.invites (community_id, created_by, code) values (:'tzm_id'::uuid, :'tzm_inviter'::uuid, 'TZMENDOZALINK');
insert into public.memberships (community_id, user_id, role, created_at, joined_via_invite_id)
  values (:'tzm_id'::uuid, :'tzm_joiner'::uuid, 'member', '2026-11-30 23:30:00-03:00'::timestamptz, (select id from public.invites where code = 'TZMENDOZALINK'));

select is(
  public.count_monthly_invite_joins(:'tzm_id'::uuid, :'tzm_inviter'::uuid, '2026-11-15 12:00:00-03:00'::timestamptz),
  1,
  'a Mendoza join at 23:30 local on 30 Nov counts in November, even though it is already 1 Dec in UTC'
);
select is(
  public.count_monthly_invite_joins(:'tzm_id'::uuid, :'tzm_inviter'::uuid, '2026-12-15 12:00:00-03:00'::timestamptz),
  0,
  'and does not count in December just because UTC had already turned the day'
);

-- Kiritimati (UTC+14, ahead of UTC): 00:30 local on the 1st of December is
-- still 10:30 UTC on 30 November - already December locally.
select test_helpers.create_community('invlimits-tz-kiritimati') as tzk_id \gset
update public.communities set time_zone = 'Pacific/Kiritimati' where id = :'tzk_id'::uuid;
select test_helpers.create_user('inv-tz-kiritimati-inviter') as tzk_inviter \gset
select test_helpers.add_membership(:'tzk_id'::uuid, :'tzk_inviter'::uuid, 'member');
select test_helpers.create_user('inv-tz-kiritimati-joiner') as tzk_joiner \gset
insert into public.invites (community_id, created_by, code) values (:'tzk_id'::uuid, :'tzk_inviter'::uuid, 'TZKIRITIMATILINK');
insert into public.memberships (community_id, user_id, role, created_at, joined_via_invite_id)
  values (:'tzk_id'::uuid, :'tzk_joiner'::uuid, 'member', '2026-12-01 00:30:00+14:00'::timestamptz, (select id from public.invites where code = 'TZKIRITIMATILINK'));

select is(
  public.count_monthly_invite_joins(:'tzk_id'::uuid, :'tzk_inviter'::uuid, '2026-12-15 12:00:00+14:00'::timestamptz),
  1,
  'a Kiritimati join at 00:30 local on 1 Dec counts in December, even though it is still 30 Nov in UTC'
);
select is(
  public.count_monthly_invite_joins(:'tzk_id'::uuid, :'tzk_inviter'::uuid, '2026-11-15 12:00:00+14:00'::timestamptz),
  0,
  'and does not count in November just because UTC had not yet turned the day'
);

select * from finish();
rollback;
