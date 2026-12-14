-- Community purpose ("de qué va la comunidad") and the plan ideas written
-- from it: admins set them, members of the community read them, nobody else
-- does. Fixture slugs 'purpose-test' and
-- 'purpose-other-test'.
begin;
select plan(23);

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

-- Plan ideas ---------------------------------------------------------------
select is(has_function_privilege('anon', 'public.replace_community_plan_ideas(uuid, jsonb)', 'execute'), false, 'anon cannot execute replace_community_plan_ideas');
select is(has_function_privilege('authenticated', 'public.replace_community_plan_ideas(uuid, jsonb)', 'execute'), true, 'members can execute replace_community_plan_ideas (it checks admin inside)');

\set ideas '[{"idea_id":"c-abc123","title":"noche de demos de agentes","line":"cinco minutos por proyecto y preguntas.","type":"casual_meetup","location_type":"in_person","weekday":4,"time":"19:00","capacity":16,"venue_categories":["cowork"],"place_hint":"cowork, a definir","topics":["ia","demos"]},{"idea_id":"c-def456","title":"llamada de builders cripto","line":"cada uno cuenta en qué anda, cuarenta minutos.","type":"group_call","location_type":"online","weekday":1,"time":"19:00","capacity":20,"venue_categories":[],"place_hint":"online","topics":["cripto"]}]'
\set bad_ideas '[{"idea_id":"c-zzz999","title":"cena en una casa cualquiera","line":"una idea de un tipo que no se permite.","type":"home","location_type":"in_person","weekday":4,"time":"19:00","capacity":16,"venue_categories":["cowork"],"place_hint":"una casa","topics":[]}]'

call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format('select public.replace_community_plan_ideas(%L::uuid, %L::jsonb)', :'c_id', :'ideas'),
  'solo un admin puede cambiar los ajustes',
  'a member cannot replace the ideas'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'admin_id'::uuid);
select is(public.replace_community_plan_ideas(:'c_id'::uuid, :'ideas'::jsonb), 2, 'an admin stores the ideas');
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'member_id'::uuid);
select is(
  (select array_agg(idea_id order by position) from public.community_plan_ideas where community_id = :'c_id'::uuid),
  array['c-abc123', 'c-def456'],
  'a member reads their community''s ideas, in order'
);
select throws_ok(
  format('insert into public.community_plan_ideas (community_id, idea_id, position, title, line, type, location_type, weekday, "time", capacity, place_hint) values (%L::uuid, %L, 9, %L, %L, %L, %L, 1, %L, 8, %L)',
         :'c_id', 'c-hack01', 'una idea metida a mano', 'no debería poder entrar así.', 'casual_meetup', 'in_person', '19:00', 'bar'),
  '42501',
  null,
  'a member cannot insert an idea directly'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is(
  (select count(*)::integer from public.community_plan_ideas where community_id = :'c_id'::uuid),
  0,
  'someone outside the community reads none of its ideas'
);
call test_helpers.clear_authentication();

-- A bad idea fails the whole call and the old ideas stay.
call test_helpers.authenticate_as(:'admin_id'::uuid);
select throws_ok(
  format('select public.replace_community_plan_ideas(%L::uuid, %L::jsonb)', :'c_id', :'bad_ideas'),
  '23514',
  null,
  'an idea of a type that is not allowed is refused'
);
select is(
  (select count(*)::integer from public.community_plan_ideas where community_id = :'c_id'::uuid),
  2,
  'and the ideas that were there stay'
);
select is(public.replace_community_plan_ideas(:'c_id'::uuid, '[]'::jsonb), 0, 'an empty list clears the ideas');
select is(
  (select count(*)::integer from public.community_plan_ideas where community_id = :'c_id'::uuid),
  0,
  'no ideas are left after clearing'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
