-- Community purpose ("de qué va la comunidad"): admins set it, members of
-- the community read it, nobody else does. Fixture slugs 'purpose-test' and
-- 'purpose-other-test'.
begin;
select plan(12);

select is(has_function_privilege('anon', 'public.set_community_purpose(uuid, text)', 'execute'), false, 'anon cannot execute set_community_purpose');
select is(has_function_privilege('authenticated', 'public.set_community_purpose(uuid, text)', 'execute'), true, 'members can execute set_community_purpose (it checks admin inside)');

select test_helpers.create_community('purpose-test') as c_id \gset
select test_helpers.create_community('purpose-other-test') as other_c_id \gset
select test_helpers.create_user('purpose-admin') as admin_id \gset
select test_helpers.create_user('purpose-organizer') as organizer_id \gset
select test_helpers.create_user('purpose-member') as member_id \gset
select test_helpers.create_user('purpose-outsider') as outsider_id \gset
select test_helpers.add_membership(:'c_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'c_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'c_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'other_c_id'::uuid, :'outsider_id'::uuid, 'admin');

-- Only an admin of that community.
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format('select public.set_community_purpose(%L::uuid, %L)', :'c_id', 'comunidad de ia'),
  'solo un admin puede cambiar los ajustes',
  'a member cannot set the purpose'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'organizer_id'::uuid);
select throws_ok(
  format('select public.set_community_purpose(%L::uuid, %L)', :'c_id', 'comunidad de ia'),
  'solo un admin puede cambiar los ajustes',
  'an organizer cannot set the purpose'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format('select public.set_community_purpose(%L::uuid, %L)', :'c_id', 'comunidad de ia'),
  'solo un admin puede cambiar los ajustes',
  'an admin of another community cannot set the purpose'
);
call test_helpers.clear_authentication();

-- The admin sets it; the text is trimmed.
call test_helpers.authenticate_as(:'admin_id'::uuid);
select is(
  public.set_community_purpose(:'c_id'::uuid, '  proyectos de ia y cripto en argentina  '),
  'proyectos de ia y cripto en argentina',
  'an admin sets the purpose, trimmed'
);
select throws_ok(
  format('select public.set_community_purpose(%L::uuid, %L)', :'c_id', repeat('a', 601)),
  'el texto puede tener hasta 600 caracteres',
  'the purpose is at most 600 characters'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::integer from public.panel_audit_log
   where community_id = :'c_id'::uuid and action = 'settings_update' and details -> 'after' ->> 'purpose' = 'proyectos de ia y cripto en argentina'),
  1,
  'the change is in the audit log'
);

-- Members of the community read it; people outside don't see the row.
call test_helpers.authenticate_as(:'member_id'::uuid);
select is(
  (select purpose from public.communities where id = :'c_id'::uuid),
  'proyectos de ia y cripto en argentina',
  'a member reads their community''s purpose'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is(
  (select count(*)::integer from public.communities where id = :'c_id'::uuid and purpose is not null),
  0,
  'someone outside the community does not read its purpose'
);
call test_helpers.clear_authentication();

-- Saving the same text again writes no second audit row; an empty text clears it.
call test_helpers.authenticate_as(:'admin_id'::uuid);
select public.set_community_purpose(:'c_id'::uuid, 'proyectos de ia y cripto en argentina');
select is(public.set_community_purpose(:'c_id'::uuid, '   '), null, 'an empty text clears the purpose');
call test_helpers.clear_authentication();

select is(
  (select count(*)::integer from public.panel_audit_log
   where community_id = :'c_id'::uuid and action = 'settings_update' and details -> 'before' ? 'purpose'),
  2,
  'one audit row per real change (set, clear), none for the unchanged save'
);

select * from finish();
rollback;
