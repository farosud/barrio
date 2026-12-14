-- Interests learned from a member's public X: private to the member, own
-- rows only, gone with the account. Invented fixtures only (@example.test
-- users, faro-test-NNN community, faro_test_* handles).
begin;
select plan(24);

select test_helpers.create_community('faro-test-301') as faro_id \gset
select test_helpers.create_user('mi-alice') as alice_id \gset
select test_helpers.create_user('mi-bob') as bob_id \gset
select test_helpers.create_user('mi-host') as host_id \gset
select test_helpers.add_membership(:'faro_id'::uuid, :'alice_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'bob_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'organizer');

-- Shape ---------------------------------------------------------------------

select is(has_table_privilege('anon', 'public.member_interests', 'select'), false, 'anon has no access to member_interests');
select is(has_table_privilege('anon', 'public.member_interest_sources', 'select'), false, 'anon has no access to member_interest_sources');
select is(has_table_privilege('authenticated', 'public.member_interests', 'truncate'), false, 'authenticated cannot truncate member_interests');
select is(
  (select relrowsecurity from pg_class where oid = 'public.member_interests'::regclass),
  true,
  'RLS is on for member_interests'
);
select is(
  (select relrowsecurity from pg_class where oid = 'public.member_interest_sources'::regclass),
  true,
  'RLS is on for member_interest_sources'
);

-- Own rows ------------------------------------------------------------------

call test_helpers.authenticate_as(:'alice_id'::uuid);

select lives_ok(
  format($q$insert into public.member_interests (user_id, source, label, kind, weight) values (%L, 'x', 'correr', 'activity', 0.8), (%L, 'x', 'cafés', 'place', 0.4)$q$, :'alice_id', :'alice_id'),
  'a member inserts their own interests'
);
select lives_ok(
  format($q$insert into public.member_interest_sources (user_id, source, handle, status) values (%L, 'x', 'faro_test_run', 'ok')$q$, :'alice_id'),
  'a member records their own source'
);
select is((select count(*)::int from public.member_interests), 2, 'a member reads their own interests');
select is((select count(*)::int from public.member_interest_sources), 1, 'a member reads their own source row');

select throws_ok(
  format($q$insert into public.member_interests (user_id, source, label, kind, weight) values (%L, 'x', 'correr', 'activity', 0.5)$q$, :'alice_id'),
  '23505', null,
  'the same label from the same network is one row'
);

select lives_ok(
  format($q$update public.member_interests set hidden = true where user_id = %L and label = 'cafés'$q$, :'alice_id'),
  'a member hides one of their interests'
);
select is((select hidden from public.member_interests where label = 'cafés'), true, 'the interest is hidden');

select lives_ok(
  format($q$update public.member_interest_sources set muted_labels = array['cafés'] where user_id = %L$q$, :'alice_id'),
  'a member remembers a label they deleted'
);
select lives_ok($q$delete from public.member_interests where label = 'cafés'$q$, 'a member deletes one of their interests');
select is((select count(*)::int from public.member_interests), 1, 'only that interest is gone');

-- Shape checks --------------------------------------------------------------

select throws_ok(
  format($q$insert into public.member_interests (user_id, source, label, kind, weight) values (%L, 'x', 'otra', 'activity', 1.5)$q$, :'alice_id'),
  '23514', null,
  'a weight over 1 is rejected'
);
select throws_ok(
  format($q$insert into public.member_interests (user_id, source, label, kind, weight) values (%L, 'x', 'otra', 'secreto', 0.5)$q$, :'alice_id'),
  '23514', null,
  'an unknown kind is rejected'
);

-- Nobody else ---------------------------------------------------------------

call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'bob_id'::uuid);

select is((select count(*)::int from public.member_interests), 0, 'another member of the same community reads nothing');
select is((select count(*)::int from public.member_interest_sources), 0, 'another member reads no source rows');
select throws_ok(
  format($q$insert into public.member_interests (user_id, source, label, kind, weight) values (%L, 'x', 'libros', 'activity', 0.5)$q$, :'alice_id'),
  '42501', null,
  'a member cannot write interests for someone else'
);
update public.member_interests set hidden = true where user_id = :'alice_id'::uuid;
delete from public.member_interests where user_id = :'alice_id'::uuid;

call test_helpers.clear_authentication();
select is(
  (select count(*)::int from public.member_interests where user_id = :'alice_id'::uuid and hidden = false),
  1,
  'a member can neither update nor delete someone else''s interests (the row is untouched)'
);

call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'host_id'::uuid);
select is((select count(*)::int from public.member_interests), 0, 'an organizer of the same community reads nothing either');
call test_helpers.clear_authentication();

-- The account goes, the interests go ------------------------------------------

select is((select count(*)::int from public.member_interests where user_id = :'alice_id'::uuid), 1, 'before deleting the account the interest row exists');
delete from auth.users where id = :'alice_id'::uuid;
select is(
  (select count(*)::int from public.member_interests where user_id = :'alice_id'::uuid)
    + (select count(*)::int from public.member_interest_sources where user_id = :'alice_id'::uuid),
  0,
  'deleting the account removes the interests and the source row'
);

select * from finish();
rollback;
