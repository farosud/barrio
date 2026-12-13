-- Ticket 019: join requests - the landing read, request_to_join(),
-- list_join_requests(), decide_join_request() and set_join_question().
-- Unique fixture slugs (faro-test-019, faro-test-019-pub, faro-test-019-inv) -
-- never the real seeded 'faro' or the shared 'faro-test'.
begin;
select plan(51);

select test_helpers.create_community('faro-test-019', 'faro test 019') as req_c_id \gset
select test_helpers.create_community('faro-test-019-pub', 'faro test 019 pub') as pub_c_id \gset
select test_helpers.create_community('faro-test-019-inv', 'faro test 019 inv') as inv_c_id \gset

update public.communities set access_mode = 'request', rules = 'respeto y buena onda', join_question = '¿cómo nos conociste?'
  where id = :'req_c_id'::uuid;
update public.communities set access_mode = 'public', rules = 'reglas publicas' where id = :'pub_c_id'::uuid;
update public.communities set access_mode = 'invite_only' where id = :'inv_c_id'::uuid;

select test_helpers.create_user('admin019') as admin_id \gset
select test_helpers.create_user('org019a') as org1_id \gset
select test_helpers.create_user('org019b') as org2_id \gset
select test_helpers.create_user('member019') as member_id \gset
select test_helpers.create_user('req019a') as req1_id \gset
select test_helpers.create_user('req019b') as req2_id \gset
select test_helpers.create_user('unverified019') as unverified_id \gset

update public.users set email_verified_at = now()
  where id in (:'admin_id'::uuid, :'org1_id'::uuid, :'org2_id'::uuid, :'member_id'::uuid, :'req1_id'::uuid, :'req2_id'::uuid);
update public.users set conduct_accepted_at = now(), conduct_version = 'test' where id = :'req1_id'::uuid;

select test_helpers.add_membership(:'req_c_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'req_c_id'::uuid, :'org1_id'::uuid, 'organizer');
select test_helpers.add_membership(:'req_c_id'::uuid, :'org2_id'::uuid, 'organizer');
select test_helpers.add_membership(:'req_c_id'::uuid, :'member_id'::uuid, 'member');

-- org2 blocked req2 before req2 ever asks (blocks must not stop the request).
insert into public.blocks (blocker_id, blocked_id) values (:'org2_id'::uuid, :'req2_id'::uuid);

-- Landing ------------------------------------------------------------------
call test_helpers.authenticate_as(:'req1_id'::uuid);
select is(
  (select count(*)::int from public.get_community_landing('faro-test-019')),
  1,
  'a non-member sees the landing of a request community'
);
select is(
  (select rules from public.get_community_landing('faro-test-019')),
  'respeto y buena onda',
  'the landing returns the stored rules'
);
select is(
  (select join_question from public.get_community_landing('faro-test-019')),
  '¿cómo nos conociste?',
  'the landing returns the join question'
);
select is(
  (select is_member from public.get_community_landing('faro-test-019')),
  false,
  'the landing says the caller is not a member'
);
select is(
  (select count(*)::int from public.get_community_landing('faro-test-019-pub')),
  1,
  'a non-member sees the landing of a public community'
);
select is(
  (select count(*)::int from public.get_community_landing('faro-test-019-inv')),
  0,
  'an invite-only community has no landing for a non-member (same as an unknown slug)'
);
select is(
  (select count(*)::int from public.get_community_landing('faro-test-019-nope')),
  0,
  'an unknown slug has no landing'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.get_community_landing('faro-test-019')),
  0,
  'a signed-out caller gets no landing'
);

call test_helpers.authenticate_as(:'member_id'::uuid);
select is(
  (select is_member from public.get_community_landing('faro-test-019')),
  true,
  'a member sees themselves as a member on the landing'
);
call test_helpers.clear_authentication();

-- Requesting ---------------------------------------------------------------
call test_helpers.authenticate_as(:'unverified_id'::uuid);
select throws_ok(
  $sql$select public.request_to_join('faro-test-019', 'hola', null)$sql$,
  'only a verified member can ask to join a community',
  'an unverified member cannot ask to join'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'req1_id'::uuid);
select is(
  public.request_to_join('faro-test-019', '  por un amigo  ', 'me interesa mucho'),
  'requested',
  'a verified person can request to join a request community'
);
select is(
  public.request_to_join('faro-test-019', 'otra vez', null),
  'already_pending',
  'a second pending request is refused'
);
select is(
  public.request_to_join('faro-test-019-inv', 'hola', null),
  'not_found',
  'an invite-only community refuses requests like an unknown slug'
);
select is(
  public.request_to_join('faro-test-019-pub', 'hola', null),
  'not_accepting',
  'a public community tells the person to join directly'
);
select is(
  public.request_to_join('faro-test-019-nope', 'hola', null),
  'not_found',
  'an unknown slug is not found'
);
select throws_ok(
  format('select public.request_to_join(%L, %L, null)', 'faro-test-019', repeat('a', 501)),
  'answer_too_long',
  'an answer over 500 characters is refused'
);
select is(
  (select request_status from public.get_community_landing('faro-test-019')),
  'pending',
  'the landing shows the caller their pending request'
);
select is(
  (select count(*)::int from public.join_requests where community_id = :'req_c_id'::uuid),
  1,
  'a person reads their own request'
);
select throws_ok(
  format('insert into public.join_requests (community_id, user_id) values (%L, %L)', :'req_c_id', :'req1_id'),
  '42501',
  null,
  'there is no direct insert path into join_requests'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.join_requests where community_id = :'req_c_id'::uuid and user_id = :'req1_id'::uuid and status = 'pending'),
  1,
  'exactly one pending request exists after the duplicate attempt'
);
select is(
  (select answer from public.join_requests where user_id = :'req1_id'::uuid),
  'por un amigo',
  'the answer is trimmed and stored'
);

call test_helpers.authenticate_as(:'member_id'::uuid);
select is(
  public.request_to_join('faro-test-019', 'hola', null),
  'already_member',
  'a member cannot ask to join their own community'
);
select is(
  (select count(*)::int from public.join_requests),
  0,
  'a plain member cannot read anyone else''s request'
);
select throws_ok(
  format('select * from public.list_join_requests(%L)', :'req_c_id'),
  'solo organizadores y admins ven las solicitudes',
  'a plain member cannot list requests'
);
call test_helpers.clear_authentication();

-- org2 blocked req2, and req2 can still ask without being told anything.
call test_helpers.authenticate_as(:'req2_id'::uuid);
select is(
  public.request_to_join('faro-test-019', 'quiero sumarme', null),
  'requested',
  'a person blocked by an organizer can still request (the block is not revealed)'
);
select is(
  (select count(*)::int from public.join_requests where user_id <> :'req2_id'::uuid),
  0,
  'a requester never reads anyone else''s request'
);
call test_helpers.clear_authentication();

select id as r1_id from public.join_requests where user_id = :'req1_id'::uuid and community_id = :'req_c_id'::uuid \gset
select id as r2_id from public.join_requests where user_id = :'req2_id'::uuid and community_id = :'req_c_id'::uuid \gset

-- Listing and blocks ---------------------------------------------------------
call test_helpers.authenticate_as(:'org1_id'::uuid);
select is(
  (select count(*)::int from public.list_join_requests(:'req_c_id'::uuid)),
  2,
  'an organizer without blocks sees both pending requests'
);
select is(
  (select answer from public.list_join_requests(:'req_c_id'::uuid) where request_id = :'r1_id'::uuid),
  'por un amigo',
  'the list shows what the person wrote'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'org2_id'::uuid);
select is(
  (select count(*)::int from public.list_join_requests(:'req_c_id'::uuid)),
  1,
  'an organizer who blocked someone does not see that person''s request'
);
select throws_ok(
  format('select public.decide_join_request(%L, %L)', :'r2_id', 'approved'),
  'no encontramos esa solicitud',
  'the blocking organizer cannot decide it'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format('select public.decide_join_request(%L, %L)', :'r1_id', 'approved'),
  'no encontramos esa solicitud',
  'a plain member cannot decide (same message as an unknown request)'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'org1_id'::uuid);
select throws_ok(
  format('select public.decide_join_request(%L, %L)', gen_random_uuid(), 'approved'),
  'no encontramos esa solicitud',
  'an unknown request id gives the same message'
);
select throws_ok(
  format('select public.decide_join_request(%L, %L)', :'r1_id', 'maybe'),
  'decision must be approved or declined',
  'only approved or declined are valid decisions'
);

-- Approve ------------------------------------------------------------------
select is(
  public.decide_join_request(:'r1_id'::uuid, 'approved'),
  'approved',
  'an organizer approves a request'
);
select is(
  public.decide_join_request(:'r1_id'::uuid, 'declined'),
  'already_decided',
  'a decided request cannot be decided again'
);
call test_helpers.clear_authentication();

select is(
  (select role::text from public.memberships where community_id = :'req_c_id'::uuid and user_id = :'req1_id'::uuid),
  'member',
  'approving creates a plain membership'
);
select isnt(
  (select conduct_accepted_at from public.memberships where community_id = :'req_c_id'::uuid and user_id = :'req1_id'::uuid),
  null::timestamptz,
  'the new membership carries the person''s conduct acceptance'
);
select is(
  (select status::text || ':' || (decided_by = :'org1_id'::uuid)::text from public.join_requests where id = :'r1_id'::uuid),
  'approved:true',
  'the request records its status and who decided'
);
select is(
  (select payload ->> 'community_slug' from public.notifications where user_id = :'req1_id'::uuid and type = 'join_request_approved'),
  'faro-test-019',
  'the person gets an in-app approval notification'
);
select is(
  (select (payload ? 'decided_by') or (payload ? 'blocked') from public.notifications where user_id = :'req1_id'::uuid and type = 'join_request_approved'),
  false,
  'the notification says nothing about who decided or any block'
);

-- Decline and cooldown -------------------------------------------------------
call test_helpers.authenticate_as(:'org1_id'::uuid);
select is(
  public.decide_join_request(:'r2_id'::uuid, 'declined'),
  'declined',
  'another organizer can still decide a request the blocking organizer cannot'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.memberships where community_id = :'req_c_id'::uuid and user_id = :'req2_id'::uuid),
  0,
  'declining creates no membership'
);
select is(
  (select count(*)::int from public.notifications where user_id = :'req2_id'::uuid and type = 'join_request_declined'),
  1,
  'the person gets an in-app decline notification'
);

call test_helpers.authenticate_as(:'req2_id'::uuid);
select is(
  public.request_to_join('faro-test-019', 'de nuevo', null),
  'cooldown',
  'a declined request cannot be repeated right away'
);
select is(
  (select request_status from public.get_community_landing('faro-test-019')),
  'declined',
  'the landing shows the caller their declined request'
);
call test_helpers.clear_authentication();

update public.join_requests set decided_at = now() - interval '8 days' where id = :'r2_id'::uuid;

call test_helpers.authenticate_as(:'req2_id'::uuid);
select is(
  public.request_to_join('faro-test-019', 'de nuevo', null),
  'requested',
  'after a week a declined person can ask again'
);
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.join_requests where user_id = :'req2_id'::uuid and community_id = :'req_c_id'::uuid),
  2,
  'the second request is a new row; the declined one stays as history'
);

-- Join question ---------------------------------------------------------------
call test_helpers.authenticate_as(:'org1_id'::uuid);
select throws_ok(
  format('select public.set_join_question(%L, %L)', :'req_c_id', 'nueva pregunta'),
  'solo los admins cambian la pregunta',
  'an organizer cannot change the join question'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'admin_id'::uuid);
select lives_ok(
  format('select public.set_join_question(%L, %L)', :'req_c_id', '  ¿quién te recomendó?  '),
  'an admin sets the join question'
);
select throws_ok(
  format('select public.set_join_question(%L, %L)', :'req_c_id', repeat('q', 201)),
  'question_too_long',
  'a question over 200 characters is refused'
);
call test_helpers.clear_authentication();

select is(
  (select join_question from public.communities where id = :'req_c_id'::uuid),
  '¿quién te recomendó?',
  'the question is trimmed and stored'
);

select * from finish();
rollback;
