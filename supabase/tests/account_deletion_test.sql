-- P0 gap: account deletion with a 14-day grace period (spec 3.1, P0G-11).
-- Fixture slug 'faro-test-107'.
begin;
select plan(35);

-- Grants -----------------------------------------------------------------

select is(has_function_privilege('anon', 'public.is_pending_deletion(uuid)', 'execute'), false, 'anon cannot execute is_pending_deletion');
select is(has_function_privilege('authenticated', 'public.is_pending_deletion(uuid)', 'execute'), true, 'authenticated can execute is_pending_deletion (RLS calls it)');

select is(has_function_privilege('anon', 'public.request_account_deletion()', 'execute'), false, 'anon cannot execute request_account_deletion');
select is(has_function_privilege('authenticated', 'public.request_account_deletion()', 'execute'), true, 'authenticated can execute request_account_deletion');

select is(has_function_privilege('anon', 'public.cancel_account_deletion()', 'execute'), false, 'anon cannot execute cancel_account_deletion');
select is(has_function_privilege('authenticated', 'public.cancel_account_deletion()', 'execute'), true, 'authenticated can execute cancel_account_deletion');

select is(has_function_privilege('anon', 'public.hard_delete_due_accounts(timestamptz)', 'execute'), false, 'anon cannot execute hard_delete_due_accounts');
select is(has_function_privilege('authenticated', 'public.hard_delete_due_accounts(timestamptz)', 'execute'), false, 'authenticated cannot execute hard_delete_due_accounts');
select is(has_function_privilege('service_role', 'public.hard_delete_due_accounts(timestamptz)', 'execute'), true, 'service_role can execute hard_delete_due_accounts');

-- Fixtures -----------------------------------------------------------------

select test_helpers.create_community('faro-test-107') as c_id \gset
select test_helpers.create_user('adel-member') as member_id \gset
select test_helpers.create_user('adel-other') as other_id \gset
select test_helpers.create_user('adel-organizer') as organizer_id \gset

select test_helpers.add_membership(:'c_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'other_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'organizer_id'::uuid, 'organizer');

update public.profiles set display_name = 'Member To Delete' where user_id = :'member_id'::uuid;
update public.profiles set display_name = 'Other Member' where user_id = :'other_id'::uuid;

-- Request / cancel / restore ------------------------------------------------

call test_helpers.authenticate_as(:'member_id'::uuid);
select public.request_account_deletion();
call test_helpers.clear_authentication();

select is((select deletion_requested_at from public.users where id = :'member_id'::uuid) is not null, true, 'requesting deletion sets deletion_requested_at');

call test_helpers.authenticate_as(:'member_id'::uuid);
select lives_ok('select public.request_account_deletion()', 'requesting again is idempotent');
call test_helpers.clear_authentication();

select is((select deletion_requested_at from public.users where id = :'member_id'::uuid) is not null, true, 'still pending after a second request');

call test_helpers.authenticate_as(:'member_id'::uuid);
select is(public.cancel_account_deletion(), true, 'cancel reports it actually restored the account');
call test_helpers.clear_authentication();

select is((select deletion_requested_at from public.users where id = :'member_id'::uuid) is null, true, 'cancelling clears deletion_requested_at');

call test_helpers.authenticate_as(:'member_id'::uuid);
select is(public.cancel_account_deletion(), false, 'cancelling again is a no-op and says so');
call test_helpers.clear_authentication();

-- Hidden while pending -------------------------------------------------------

call test_helpers.authenticate_as(:'member_id'::uuid);
select public.request_account_deletion();
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'other_id'::uuid);
select is(
  (select count(*)::int from public.profiles where user_id = :'member_id'::uuid),
  0,
  'a pending-deletion member''s profile is hidden from a fellow member'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'member_id'::uuid);
select is(
  (select count(*)::int from public.profiles where user_id = :'member_id'::uuid),
  1,
  'the pending-deletion member still sees their own profile'
);
call test_helpers.clear_authentication();

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'c_id'::uuid, :'other_id'::uuid, 'casual_meetup', 'plan con alguien pendiente de borrar', now() + interval '2 days', 10, 'published')
returning id as ev_id \gset
insert into public.rsvps (event_id, user_id, status) values (:'ev_id'::uuid, :'member_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'ev_id'::uuid, :'other_id'::uuid, 'going');

call test_helpers.authenticate_as(:'other_id'::uuid);
select is(
  (select count(*)::int from public.get_event_attendees(:'ev_id'::uuid) where user_id = :'member_id'::uuid),
  0,
  'get_event_attendees hides a pending-deletion attendee'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is(
  (select count(*)::int from public.get_panel_members(:'c_id'::uuid) where user_id = :'member_id'::uuid),
  0,
  'get_panel_members hides a pending-deletion member from the panel list'
);
select is(
  (select count(*)::int from public.get_panel_members(:'c_id'::uuid) where user_id = :'other_id'::uuid),
  1,
  'a normal member still shows up in the panel list'
);
call test_helpers.clear_authentication();

-- Restore via cancel while still pending -------------------------------------

call test_helpers.authenticate_as(:'member_id'::uuid);
select is(public.cancel_account_deletion(), true, 'cancel restores it again before the hard-delete job ever runs');
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'other_id'::uuid);
select is(
  (select count(*)::int from public.profiles where user_id = :'member_id'::uuid),
  1,
  'once restored, the profile is visible to fellow members again'
);
call test_helpers.clear_authentication();

-- Hard delete: 14 days later --------------------------------------------------

call test_helpers.authenticate_as(:'member_id'::uuid);
select public.request_account_deletion();
call test_helpers.clear_authentication();

-- Backdate the request so the job treats it as due - the pgTAP connection
-- runs unauthenticated (bypasses RLS) outside authenticate_as(), same as
-- every other fixture insert above.
update public.users set deletion_requested_at = now() - interval '15 days' where id = :'member_id'::uuid;

insert into public.feedback (event_id, user_id, rating, comment)
values (:'ev_id'::uuid, :'member_id'::uuid, 4, 'un texto de feedback que tiene que desaparecer');

insert into public.agent_tokens (user_id, name, token_prefix, token_hash, expires_at)
values (:'member_id'::uuid, 'token de prueba', 'brio_test1234', 'deadbeef0000000000000000000000000000000000000000000000000000', now() + interval '30 days');

insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values (:'member_id'::uuid, 'https://push.example.test/adel-member', 'p256dh-key-value', 'auth-key-value');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'c_id'::uuid, :'member_id'::uuid, 'casual_meetup', 'plan que organizó quien se borra', now() + interval '5 days', 10, 'published')
returning id as hosted_ev_id \gset

select is(
  (select public.hard_delete_due_accounts(now())),
  array[:'member_id'::uuid],
  'the hard-delete job picks up the account whose 14 days are up'
);

select is((select count(*)::int from public.profile_private where user_id = :'member_id'::uuid), 0, 'profile_private is deleted');
select is((select count(*)::int from public.profiles where user_id = :'member_id'::uuid), 0, 'profiles is deleted');
select is((select count(*)::int from public.agent_tokens where user_id = :'member_id'::uuid), 0, 'agent_tokens is deleted');
select is((select count(*)::int from public.push_subscriptions where user_id = :'member_id'::uuid), 0, 'push_subscriptions is deleted');

select is((select comment from public.feedback where event_id = :'ev_id'::uuid and rating = 4) is null, true, 'feedback free text is nulled');
select is((select rating from public.feedback where event_id = :'ev_id'::uuid and rating = 4), 4, 'the feedback rating survives for the aggregate');

-- public.users itself is only removed once the TS job calls
-- supabase.auth.admin.deleteUser(), which this pgTAP test simulates
-- directly since that admin API call isn't reachable from SQL.
select is((select deletion_requested_at from public.users where id = :'member_id'::uuid) is not null, true, 'public.users still exists until the auth user is actually deleted');

delete from auth.users where id = :'member_id'::uuid;

select is((select count(*)::int from public.users where id = :'member_id'::uuid), 0, 'deleting the auth user cascades away public.users');
select is(
  (select status from public.rsvps where event_id = :'ev_id'::uuid and user_id is null),
  'going',
  'the RSVP survives, anonymized (status kept, user_id nulled)'
);
select is(
  (select host_id from public.events where id = :'hosted_ev_id'::uuid) is null,
  true,
  'a past-hosted event survives with its host_id nulled - "ya no está en barrio" on the event page'
);
select is((select title from public.events where id = :'hosted_ev_id'::uuid), 'plan que organizó quien se borra', 'the hosted event itself is untouched otherwise');

select is(
  (select public.hard_delete_due_accounts(now())),
  '{}'::uuid[],
  'running the job again after the account is fully gone is a no-op'
);

select * from finish();
rollback;
