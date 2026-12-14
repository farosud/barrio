-- P0 gap: confirm_adult() (the age gate for Google sign-ins). Fixture slug 'faro-test-203'.
begin;
select plan(8);

select is(has_function_privilege('anon', 'public.confirm_adult()', 'execute'), false, 'anon cannot execute confirm_adult');
select is(has_function_privilege('authenticated', 'public.confirm_adult()', 'execute'), true, 'authenticated can execute confirm_adult');

select test_helpers.create_user('age-google') as google_id \gset
select test_helpers.create_user('age-other') as other_id \gset

update public.users set is_adult_confirmed = false where id in (:'google_id'::uuid, :'other_id'::uuid);

select throws_ok('select public.confirm_adult()', 'P0001', null, 'a caller with no session is refused');

call test_helpers.authenticate_as(:'google_id'::uuid);
select lives_ok('select public.confirm_adult()', 'a signed-in member can confirm they are an adult');
call test_helpers.clear_authentication();

select is((select is_adult_confirmed from public.users where id = :'google_id'::uuid), true, 'their flag is now true');
select is((select is_adult_confirmed from public.users where id = :'other_id'::uuid), false, 'nobody else''s flag changed');

call test_helpers.authenticate_as(:'google_id'::uuid);
select lives_ok('select public.confirm_adult()', 'confirming again is a no-op');
call test_helpers.clear_authentication();

select is((select is_adult_confirmed from public.users where id = :'google_id'::uuid), true, 'still true');

select * from finish();
rollback;
