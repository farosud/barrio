-- Ticket 002 acceptance criteria: every table has row level security enabled.
begin;
select plan(1);

select is(
  (
    select count(*)::int
    from pg_tables
    where schemaname = 'public'
      and rowsecurity = false
  ),
  0,
  'every table in the public schema has row level security enabled'
);

select * from finish();
rollback;
