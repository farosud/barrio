-- Proponer scroll PR 2: venues, plan_suggestions, suggestion_interest (iría),
-- suggestion_events and events.source_suggestion_id. Invented fixtures only
-- (faro-test-* communities, @example.test users, "(demo)" venues).
begin;
select plan(34);

select test_helpers.create_community('faro-test-201') as faro_id \gset
select test_helpers.create_community('faro-test-202') as other_id \gset

select test_helpers.create_user('sgmember') as member_id \gset
select test_helpers.create_user('sgmember2') as member2_id \gset
select test_helpers.create_user('sgmember3') as member3_id \gset
select test_helpers.create_user('sgunverified') as unverified_id \gset
select test_helpers.create_user('sghost') as host_id \gset
select test_helpers.create_user('sgblocked') as blocked_id \gset
select test_helpers.create_user('sgoutsider') as outsider_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'member2_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'member3_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'unverified_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'trusted_host');
select test_helpers.add_membership(:'faro_id'::uuid, :'blocked_id'::uuid, 'member');
select test_helpers.add_membership(:'other_id'::uuid, :'outsider_id'::uuid, 'member');

update public.users set email_verified_at = now()
  where id in (:'member_id'::uuid, :'member2_id'::uuid, :'member3_id'::uuid, :'host_id'::uuid, :'blocked_id'::uuid, :'outsider_id'::uuid);

insert into public.blocks (blocker_id, blocked_id) values (:'host_id'::uuid, :'blocked_id'::uuid);

insert into public.venues (source, source_ref, name, neighborhood, city, categories, photo_color, capacity_hint)
values ('seed', 'faro-test-v01', 'Vinoteca de Prueba (demo)', 'Quinta Sección', 'Mendoza', array['vinoteca'], '#5b1f2b', 12);

\set cards '[{"template_id":"cata-chica-malbec","venue_source":"seed","venue_source_ref":"faro-test-v01","type":"dinner","location_type":"in_person","weekday":5,"time":"19:30","capacity":8,"topics":["vino"]},{"template_id":"llamada-grupal","type":"group_call","location_type":"online","weekday":3,"time":"20:00","capacity":6},{"template_id":"cata-chica-malbec","venue_source":"seed","venue_source_ref":"faro-test-missing","type":"dinner","location_type":"in_person","weekday":5,"time":"19:30","capacity":8}]'

-- deal_suggestions -----------------------------------------------------------

call test_helpers.authenticate_as(:'member_id'::uuid);

select is(
  (select count(*)::int from public.deal_suggestions(:'faro_id'::uuid, :'cards'::jsonb) where suggestion_id is not null),
  2,
  'a member deals a batch: the venue card and the venue-less card get ids, the unknown venue is skipped'
);

select id as dinner_id from public.plan_suggestions where community_id = :'faro_id'::uuid and template_id = 'cata-chica-malbec' \gset
select id as call_id from public.plan_suggestions where community_id = :'faro_id'::uuid and template_id = 'llamada-grupal' \gset

select is(
  (select array_agg(suggestion_id order by template_id) from public.deal_suggestions(:'faro_id'::uuid, :'cards'::jsonb)),
  array[:'dinner_id'::uuid, :'call_id'::uuid],
  'dealing the same batch again returns the same ids (content key, idempotent)'
);

select is(
  (select count(*)::int from public.plan_suggestions where community_id = :'faro_id'::uuid),
  2,
  'no duplicate rows after a second deal, including the venue-less card'
);

select throws_ok(
  format('select * from public.deal_suggestions(%L::uuid, (select jsonb_agg(c) from generate_series(1, 31) g, lateral (select %L::jsonb as c) x))',
         :'faro_id', '{"template_id":"llamada-grupal","type":"group_call","location_type":"online","weekday":3,"time":"20:00","capacity":6}'),
  'P0001', 'at most 30 cards per batch',
  'a batch is capped at 30 cards'
);

select throws_ok(
  format('insert into public.plan_suggestions (community_id, template_id, type, location_type, weekday, "time", capacity) values (%L, %L, %L, %L, 1, %L, 5)',
         :'faro_id', 'directo', 'dinner', 'in_person', '20:00'),
  '42501', null,
  'members cannot insert plan_suggestions directly'
);

select throws_ok(
  format('insert into public.venues (source, source_ref, name, city) values (%L, %L, %L, %L)', 'seed', 'faro-test-v99', 'Otro (demo)', 'Mendoza'),
  '42501', null,
  'members cannot write venues'
);

select is((select count(*)::int from public.venues where source_ref = 'faro-test-v01'), 1, 'signed-in users can read venues');
select is((select count(*)::int from public.plan_suggestions where community_id = :'faro_id'::uuid), 2, 'members read their community''s suggestions');

call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format('select * from public.deal_suggestions(%L::uuid, %L::jsonb)', :'faro_id', :'cards'),
  'P0001', 'only a member of the community can deal its suggestions',
  'a non-member cannot deal another community''s suggestions'
);
select is((select count(*)::int from public.plan_suggestions where community_id = :'faro_id'::uuid), 0, 'a non-member reads none of another community''s suggestions');
select throws_ok(
  format('insert into public.suggestion_interest (suggestion_id, user_id) values (%L, %L)', :'dinner_id', :'outsider_id'),
  '42501', null,
  'a non-member cannot say iría to another community''s suggestion'
);
select is((select count(*)::int from public.get_suggestion_interest_counts(array[:'dinner_id'::uuid])), 0, 'a non-member gets no counts');
call test_helpers.clear_authentication();

-- suggestion_interest RLS -------------------------------------------------------

call test_helpers.authenticate_as(:'member_id'::uuid);
select lives_ok(
  format('insert into public.suggestion_interest (suggestion_id, user_id) values (%L, %L)', :'dinner_id', :'member_id'),
  'a verified member says iría for themselves'
);
select is(
  (select interest_count from public.get_suggestion_interest_counts(array[:'dinner_id'::uuid])),
  1,
  'with only their own tap, the member sees 1 (it is them)'
);
select is((select mine from public.get_suggestion_interest_counts(array[:'dinner_id'::uuid])), true, 'mine is true after tapping');
select throws_ok(
  format('insert into public.suggestion_interest (suggestion_id, user_id) values (%L, %L)', :'call_id', :'member2_id'),
  '42501', null,
  'a member cannot say iría on someone else''s behalf'
);
select throws_ok(
  format('insert into public.suggestion_interest (suggestion_id, user_id, notified_event_id) values (%L, %L, gen_random_uuid())', :'call_id', :'member_id'),
  '42501', null,
  'a member cannot set notified_event_id'
);
select throws_ok(
  format('update public.suggestion_interest set created_at = now() where user_id = %L', :'member_id'),
  '42501', null,
  'interest rows cannot be updated'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'unverified_id'::uuid);
select throws_ok(
  format('insert into public.suggestion_interest (suggestion_id, user_id) values (%L, %L)', :'dinner_id', :'unverified_id'),
  '42501', null,
  'a member without a verified email cannot say iría'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'member2_id'::uuid);
select is(
  (select interest_count from public.get_suggestion_interest_counts(array[:'dinner_id'::uuid])),
  0,
  'one other person''s tap is hidden as 0 (1 could identify someone)'
);
insert into public.suggestion_interest (suggestion_id, user_id) values (:'dinner_id'::uuid, :'member2_id'::uuid);
select is(
  (select count(*)::int from public.suggestion_interest where suggestion_id = :'dinner_id'::uuid),
  1,
  'a member only reads their own interest rows, never other people''s'
);
delete from public.suggestion_interest where user_id = :'member_id'::uuid;
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.suggestion_interest where user_id = :'member_id'::uuid),
  1,
  'deleting someone else''s interest row does nothing'
);

insert into public.suggestion_interest (suggestion_id, user_id) values
  (:'dinner_id'::uuid, :'member3_id'::uuid),
  (:'dinner_id'::uuid, :'blocked_id'::uuid);

call test_helpers.authenticate_as(:'member3_id'::uuid);
select is(
  (select (interest_count, mine)::text from public.get_suggestion_interest_counts(array[:'dinner_id'::uuid, :'call_id'::uuid]) where suggestion_id = :'dinner_id'::uuid),
  '(4,t)',
  'counts include everyone still a member, and say whether the caller is one of them'
);
delete from public.suggestion_interest where suggestion_id = :'dinner_id'::uuid and user_id = :'member3_id'::uuid;
select is((select count(*)::int from public.suggestion_interest where user_id = :'member3_id'::uuid), 0, 'a member can take back their own iría');
call test_helpers.clear_authentication();

-- get_suggestion_interest_for_host (D3: count only) --------------------------------

call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  public.get_suggestion_interest_for_host(:'dinner_id'::uuid),
  2,
  'a host who can publish the type gets a count of invitable people: blocked people are left out'
);
call test_helpers.clear_authentication();

insert into public.plan_suggestions (community_id, template_id, type, location_type, weekday, "time", capacity)
values (:'faro_id'::uuid, 'cena-en-casa', 'home', 'in_person', 5, '21:00', 8)
returning id as home_id \gset

call test_helpers.authenticate_as(:'member_id'::uuid);
select is(public.get_suggestion_interest_for_host(:'dinner_id'::uuid), 2, 'a member whose dinner goes to review can still see the count (they can propose it)');
select is(public.get_suggestion_interest_for_host(:'home_id'::uuid), null::integer, 'a member who cannot propose home plans gets nothing');

-- suggestion_events ----------------------------------------------------------------

select lives_ok(
  format('insert into public.suggestion_events (user_id, suggestion_id, kind, reason) values (%L, %L, %L, %L)', :'member_id', :'dinner_id', 'dismiss', 'venue'),
  'a member logs their own dismiss with a reason'
);
select throws_ok(
  format('insert into public.suggestion_events (user_id, suggestion_id, kind) values (%L, %L, %L)', :'member2_id', :'dinner_id', 'seen'),
  '42501', null,
  'a member cannot log events for someone else'
);
select throws_ok(
  format('insert into public.suggestion_events (user_id, suggestion_id, kind, reason) values (%L, %L, %L, %L)', :'member_id', :'dinner_id', 'seen', 'venue'),
  '23514', null,
  'a reason only goes with a dismiss'
);
call test_helpers.clear_authentication();

insert into public.suggestion_events (user_id, suggestion_id, kind) values (:'member2_id'::uuid, :'dinner_id'::uuid, 'seen');
call test_helpers.authenticate_as(:'member_id'::uuid);
select is((select count(*)::int from public.suggestion_events), 1, 'a member reads only their own card events');
call test_helpers.clear_authentication();

-- events.source_suggestion_id ---------------------------------------------------------

insert into public.events (community_id, host_id, type, title, location_type, start_at, max_people, status, source_suggestion_id)
values (:'faro_id'::uuid, :'host_id'::uuid, 'dinner', 'cata remixada', 'in_person', now() + interval '2 days', 8, 'published', :'dinner_id'::uuid)
returning id as event_id \gset

select throws_ok(
  format('insert into public.events (community_id, host_id, type, title, location_type, start_at, max_people, status, source_suggestion_id) values (%L, %L, %L, %L, %L, now() + interval ''2 days'', 8, %L, %L)',
         :'other_id', :'outsider_id', 'dinner', 'cata ajena', 'in_person', 'published', :'dinner_id'),
  '23503', null,
  'a plan can only point at a suggestion from its own community'
);

delete from public.plan_suggestions where id = :'dinner_id'::uuid;
select is(
  (select (source_suggestion_id is null and community_id = :'faro_id'::uuid) from public.events where id = :'event_id'::uuid),
  true,
  'deleting a suggestion clears the link and keeps the plan in its community'
);

select is(
  (select bool_or(has_function_privilege('anon', p.oid, 'execute'))
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('deal_suggestions', 'get_suggestion_interest_counts', 'get_suggestion_interest_for_host')),
  false,
  'logged-out callers cannot run the suggestion functions'
);

select * from finish();
rollback;
