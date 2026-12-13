-- P0 gap: "menos de esto" (feed_less_types). Fixture slug 'faro-test-105'.
begin;
select plan(5);

select test_helpers.create_user('less-a') as a_id \gset
select test_helpers.create_user('less-b') as b_id \gset

call test_helpers.authenticate_as(:'a_id'::uuid);
select lives_ok(
  format($sql$insert into public.feed_less_types (user_id, event_type) values (%L::uuid, 'dinner')$sql$, :'a_id'::uuid),
  'a member can ask for less of a type'
);
select throws_ok(
  format($sql$insert into public.feed_less_types (user_id, event_type) values (%L::uuid, 'workshop')$sql$, :'b_id'::uuid),
  '42501',
  null,
  'but not on behalf of someone else'
);
select is((select count(*)::int from public.feed_less_types), 1, 'a member reads their own rows');
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'b_id'::uuid);
select is((select count(*)::int from public.feed_less_types), 0, 'and nobody else can read them');
delete from public.feed_less_types;
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'a_id'::uuid);
delete from public.feed_less_types where event_type = 'dinner';
select is((select count(*)::int from public.feed_less_types), 0, 'the member can undo it (b could not delete a''s row)');
call test_helpers.clear_authentication();

select * from finish();
rollback;
