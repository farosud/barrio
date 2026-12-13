-- P0 gap: accessibility notes and the RSVP-gated WhatsApp link. Fixture slug 'faro-test-103'.
begin;
select plan(11);

select test_helpers.create_community('faro-test-103') as c_id \gset
select test_helpers.create_user('extras-host') as host_id \gset
select test_helpers.create_user('extras-going') as going_id \gset
select test_helpers.create_user('extras-other') as other_id \gset
select test_helpers.add_membership(:'c_id'::uuid, :'host_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'going_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'other_id'::uuid, 'member');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'c_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan con extras', now() + interval '3 days', 10, 'published')
returning id as ev_id \gset
insert into public.rsvps (event_id, user_id, status) values (:'ev_id'::uuid, :'going_id'::uuid, 'going');

call test_helpers.authenticate_as(:'other_id'::uuid);
select throws_ok(
  format($sql$select public.set_event_extras(%L::uuid, 'x', null)$sql$, :'ev_id'::uuid),
  'no podés editar este plan',
  'a member who does not manage the plan cannot set extras'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host_id'::uuid);
select lives_ok(
  format($sql$select public.set_event_extras(%L::uuid, 'entrada sin escalones', 'https://chat.whatsapp.com/AbC123')$sql$, :'ev_id'::uuid),
  'the host can set both extras'
);
select throws_ok(
  format($sql$select public.set_event_extras(%L::uuid, null, 'https://example.test/not-whatsapp')$sql$, :'ev_id'::uuid),
  'pegá un link de WhatsApp válido (chat.whatsapp.com o wa.me)',
  'a non-WhatsApp link is refused'
);
select throws_ok(
  format($sql$select public.set_event_extras(%L::uuid, %L, null)$sql$, :'ev_id'::uuid, repeat('a', 501)),
  'las notas de accesibilidad pueden tener hasta 500 caracteres',
  'notes over 500 characters are refused'
);
select is((select count(*)::int from public.event_whatsapp_links), 1, 'the host sees the link');
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'going_id'::uuid);
select is((select count(*)::int from public.event_whatsapp_links), 1, 'a going member sees the link');
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'other_id'::uuid);
select is((select count(*)::int from public.event_whatsapp_links), 0, 'a member who is not going does not see the link');
select is(
  (select accessibility_notes from public.events where id = :'ev_id'::uuid),
  'entrada sin escalones',
  'every member sees the accessibility notes'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'host_id'::uuid);
select lives_ok(
  format($sql$select public.set_event_extras(%L::uuid, '', '')$sql$, :'ev_id'::uuid),
  'blank values clear both'
);
select is((select count(*)::int from public.event_whatsapp_links), 0, 'the link is gone');
call test_helpers.clear_authentication();

select ok(
  not has_function_privilege('anon', 'public.set_event_extras(uuid, text, text)', 'execute'),
  'anon has no execute on set_event_extras'
);

select * from finish();
rollback;
