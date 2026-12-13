-- Ticket 006: propose_event() enforces the permission matrix outcome
-- (event_permission_outcome()/requires_safety_checklist() mirror
-- lib/policy/matrix.ts - see lib/policy/matrix.test.ts for the TS side),
-- verification, membership, max_people, online_url, the safety checklist,
-- and "repeat weekly" sharing one repeat_group_id. Uses a unique community
-- slug ('faro-test-006') - the real seeded 'faro' and the shared
-- 'faro-test' fixture used elsewhere are both out of bounds for new tests.
-- Every call below uses named arguments (p_name => value) rather than
-- positional ones - propose_event has 20 parameters and most calls only
-- need a handful, so named arguments avoid silently miscounting one.
begin;
select plan(24);

select test_helpers.create_community('faro-test-006') as faro_id \gset

select test_helpers.create_user('member006') as member_id \gset
select test_helpers.create_user('unverified006') as unverified_id \gset
select test_helpers.create_user('host006') as trusted_host_id \gset
select test_helpers.create_user('organizer006') as organizer_id \gset
select test_helpers.create_user('admin006') as admin_id \gset
select test_helpers.create_user('outsider006') as outsider_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'unverified_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'trusted_host_id'::uuid, 'trusted_host');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'admin_id'::uuid, 'admin');

update public.users set email_verified_at = now()
  where id in (:'member_id'::uuid, :'trusted_host_id'::uuid, :'organizer_id'::uuid, :'admin_id'::uuid);
-- unverified006 and outsider006 (not a member) are left unverified/unjoined on purpose.

-- A non-member cannot propose into this community at all.
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format(
    $sql$select public.propose_event(p_community_id => %L, p_type => 'casual_meetup', p_title => 'intento de afuera',
      p_description => null, p_location_type => 'in_person', p_start_at => now() + interval '3 days', p_max_people => 10)$sql$,
    :'faro_id'::uuid
  ),
  'only a member of the community can propose an event for it',
  'a non-member cannot propose an event'
);
call test_helpers.clear_authentication();

-- An unverified member cannot propose, even for a type they'd otherwise be allowed to publish.
call test_helpers.authenticate_as(:'unverified_id'::uuid);
select throws_ok(
  format(
    $sql$select public.propose_event(p_community_id => %L, p_type => 'casual_meetup', p_title => 'junada sin verificar',
      p_description => null, p_location_type => 'in_person', p_start_at => now() + interval '3 days', p_max_people => 10)$sql$,
    :'faro_id'::uuid
  ),
  'only a verified member can propose an event',
  'an unverified member cannot propose an event'
);
call test_helpers.clear_authentication();

-- A member publishes a casual_meetup immediately (spec 3.5).
call test_helpers.authenticate_as(:'member_id'::uuid);

select is(
  (select status::text from public.propose_event(
    p_community_id => :'faro_id'::uuid, p_type => 'casual_meetup', p_title => 'asado chico', p_description => null,
    p_location_type => 'in_person', p_start_at => now() + interval '3 days', p_max_people => 10, p_address => 'cowork centro'
  )),
  'published',
  'a member publishes a casual_meetup immediately'
);

-- A member's workshop proposal is saved as pending approval, with a matching approvals row.
select id as workshop_id from public.propose_event(
  p_community_id => :'faro_id'::uuid, p_type => 'workshop', p_title => 'taller de cocina', p_description => null,
  p_location_type => 'in_person', p_start_at => now() + interval '4 days', p_max_people => 15, p_address => 'cowork centro'
) \gset

select is(
  (select status::text from public.events where id = :'workshop_id'::uuid),
  'pending_approval',
  'a member''s workshop proposal is saved as pending approval'
);

select is(
  (select status::text from public.approvals where event_id = :'workshop_id'::uuid),
  'pending',
  'the workshop gets a pending approvals row'
);

-- A member cannot propose a home event at all (outcome "none").
select throws_ok(
  format(
    $sql$select public.propose_event(p_community_id => %L, p_type => 'home', p_title => 'junada en casa',
      p_description => null, p_location_type => 'in_person', p_start_at => now() + interval '3 days', p_max_people => 8, p_address => 'mi casa')$sql$,
    :'faro_id'::uuid
  ),
  'this role cannot propose this event type',
  'a member cannot propose a home event'
);

-- A member cannot propose a trip either (outcome "suggest" - idea-only, ticket 012).
select throws_ok(
  format(
    $sql$select public.propose_event(p_community_id => %L, p_type => 'trip', p_title => 'retiro de fin de año',
      p_description => null, p_location_type => 'in_person', p_start_at => now() + interval '10 days', p_max_people => 8)$sql$,
    :'faro_id'::uuid
  ),
  'this role cannot propose this event type',
  'a member cannot propose a trip (suggest-only)'
);

-- max_people out of range is rejected with a clear message.
select throws_ok(
  format(
    $sql$select public.propose_event(p_community_id => %L, p_type => 'casual_meetup', p_title => 'demasiada gente',
      p_description => null, p_location_type => 'in_person', p_start_at => now() + interval '3 days', p_max_people => 10000, p_address => 'plaza')$sql$,
    :'faro_id'::uuid
  ),
  'max_people must be between 1 and 9999',
  'max_people over 9999 is rejected'
);

-- An online event needs a valid http(s) online_url.
select throws_ok(
  format(
    $sql$select public.propose_event(p_community_id => %L, p_type => 'group_call', p_title => 'llamada sin link',
      p_description => null, p_location_type => 'online', p_start_at => now() + interval '3 days', p_max_people => 10)$sql$,
    :'faro_id'::uuid
  ),
  'a valid http(s) online_url is required for online or hybrid events',
  'an online event without a link is rejected'
);

-- An online event with a valid link succeeds and gets its event_online_links row.
select id as call_id from public.propose_event(
  p_community_id => :'faro_id'::uuid, p_type => 'group_call', p_title => 'llamada grupal', p_description => null,
  p_location_type => 'online', p_start_at => now() + interval '3 days', p_max_people => 10,
  p_online_url => 'https://meet.example/demo-faro'
) \gset

select is(
  (select online_url from public.event_online_links where event_id = :'call_id'::uuid),
  'https://meet.example/demo-faro',
  'an online event with a valid link gets its event_online_links row'
);

-- A home event needs the safety checklist acknowledged - a trusted host can publish it, but not without acknowledging.
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'trusted_host_id'::uuid);

select throws_ok(
  format(
    $sql$select public.propose_event(p_community_id => %L, p_type => 'home', p_title => 'junada en casa',
      p_description => null, p_location_type => 'in_person', p_start_at => now() + interval '5 days', p_max_people => 8, p_address => 'mi casa')$sql$,
    :'faro_id'::uuid
  ),
  'the safety checklist must be acknowledged for this event type',
  'a trusted host cannot propose a home event without acknowledging the safety checklist'
);

select is(
  (select status::text from public.propose_event(
    p_community_id => :'faro_id'::uuid, p_type => 'home', p_title => 'junada en casa', p_description => null,
    p_location_type => 'in_person', p_start_at => now() + interval '5 days', p_max_people => 8, p_address => 'mi casa',
    p_checklist_acknowledged => true
  )),
  'pending_approval',
  'a trusted host''s home proposal is pending approval once the checklist is acknowledged'
);

-- An admin publishing a trip does not need the safety checklist (spec 3.5: "Publish now").
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'admin_id'::uuid);

select is(
  (select status::text from public.propose_event(
    p_community_id => :'faro_id'::uuid, p_type => 'trip', p_title => 'retiro de admin', p_description => null,
    p_location_type => 'in_person', p_start_at => now() + interval '20 days', p_max_people => 8, p_address => 'sierra de la ventana'
  )),
  'published',
  'an admin publishes a trip immediately, without the safety checklist'
);

-- An organizer's trip, by contrast, does need the checklist.
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'organizer_id'::uuid);

select throws_ok(
  format(
    $sql$select public.propose_event(p_community_id => %L, p_type => 'trip', p_title => 'retiro de organizador',
      p_description => null, p_location_type => 'in_person', p_start_at => now() + interval '21 days', p_max_people => 8)$sql$,
    :'faro_id'::uuid
  ),
  'the safety checklist must be acknowledged for this event type',
  'an organizer cannot propose a trip without acknowledging the safety checklist'
);

-- "Repeat weekly": 8 occurrences, one week apart, sharing a repeat_group_id.
select array_agg(id order by start_at) as repeat_ids, array_agg(start_at order by start_at) as repeat_starts
  from public.propose_event(
    p_community_id => :'faro_id'::uuid, p_type => 'casual_meetup', p_title => 'running semanal', p_description => null,
    p_location_type => 'in_person', p_start_at => '2027-01-05 08:00:00-03'::timestamptz, p_max_people => 20,
    p_address => 'plaza independencia', p_repeat_weekly => true, p_repeat_count => 8
  ) \gset

select is(
  array_length(:'repeat_ids'::uuid[], 1),
  8,
  'repeat weekly creates 8 occurrences'
);

select is(
  (select count(distinct repeat_group_id)::int from public.events where id = any(:'repeat_ids'::uuid[])),
  1,
  'every occurrence shares the same repeat_group_id'
);

select is(
  ((:'repeat_starts'::timestamptz[])[2] - (:'repeat_starts'::timestamptz[])[1]),
  interval '7 days',
  'occurrences are exactly 7 days apart'
);

select is(
  (select count(*)::int from public.approvals where event_id = any(:'repeat_ids'::uuid[])),
  8,
  'each occurrence gets its own approvals row'
);

-- A link-imported event records its source.
select id as imported_id from public.propose_event(
  p_community_id => :'faro_id'::uuid, p_type => 'casual_meetup', p_title => 'importado de luma', p_description => null,
  p_location_type => 'in_person', p_start_at => now() + interval '6 days', p_max_people => 20, p_address => 'cowork centro',
  p_source_site => 'luma', p_source_url => 'https://lu.ma/demo', p_source_raw => '{"name": "importado de luma"}'::jsonb
) \gset

select is(
  (select source_site from public.event_sources where event_id = :'imported_id'::uuid),
  'luma',
  'a link-imported event records its source site'
);

call test_helpers.clear_authentication();

-- lib/policy/matrix.ts spot checks mirrored in SQL (event_permission_outcome).
select is(public.event_permission_outcome('member', 'home'), 'none', 'SQL mirror: member/home is none');
select is(public.event_permission_outcome('member', 'trip'), 'suggest', 'SQL mirror: member/trip is suggest');
select is(public.event_permission_outcome('admin', 'paid'), 'publish', 'SQL mirror: admin/paid is publish');
select is(public.requires_safety_checklist('admin', 'trip'), false, 'SQL mirror: admin/trip needs no checklist');
select is(public.requires_safety_checklist('organizer', 'trip'), true, 'SQL mirror: organizer/trip needs the checklist');

select * from finish();
rollback;
