-- Ticket 007: decide_approval() - who may call it (organizers/admins only,
-- never the proposer, never an organizer from a different community),
-- the three decisions' effects on events/approvals, and that an already
-- decided proposal can't be re-decided. Uses a unique community slug
-- ('faro-test-007') - never 'faro' (seeded) or the shared 'faro-test'.
begin;
select plan(17);

select test_helpers.create_community('faro-test-007') as faro_id \gset
select test_helpers.create_community('otra-007') as otra_id \gset

select test_helpers.create_user('member007') as member_id \gset
select test_helpers.create_user('organizer007') as organizer_id \gset
select test_helpers.create_user('admin007') as admin_id \gset
select test_helpers.create_user('outsideorg007') as outside_organizer_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'admin_id'::uuid, 'admin');
select test_helpers.add_membership(:'otra_id'::uuid, :'outside_organizer_id'::uuid, 'organizer');

-- Fixture proposals, inserted directly (as the pgTAP/test-helpers
-- superuser role) rather than via propose_event() - that function is
-- already covered end to end in propose_event_test.sql; this file is
-- about decide_approval() specifically.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'member_id'::uuid, 'workshop', 'taller uno', now() + interval '3 days', 10, 'pending_approval')
returning id as workshop1_id \gset
insert into public.approvals (event_id, status) values (:'workshop1_id'::uuid, 'pending');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'member_id'::uuid, 'workshop', 'taller dos', now() + interval '4 days', 10, 'pending_approval')
returning id as workshop2_id \gset
insert into public.approvals (event_id, status) values (:'workshop2_id'::uuid, 'pending');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'member_id'::uuid, 'workshop', 'taller tres', now() + interval '5 days', 10, 'pending_approval')
returning id as workshop3_id \gset
insert into public.approvals (event_id, status) values (:'workshop3_id'::uuid, 'pending');

-- A plain member cannot decide on any proposal, including their own.
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format($sql$select public.decide_approval(%L, 'approve', null)$sql$, :'workshop1_id'::uuid),
  'only organizers and admins can decide on a proposal',
  'the proposer themself cannot approve their own workshop'
);
call test_helpers.clear_authentication();

-- An organizer of a different community cannot decide on this one's proposal.
call test_helpers.authenticate_as(:'outside_organizer_id'::uuid);
select throws_ok(
  format($sql$select public.decide_approval(%L, 'approve', null)$sql$, :'workshop1_id'::uuid),
  'only organizers and admins can decide on a proposal',
  'an organizer from a different community cannot decide on this one''s proposal'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'organizer_id'::uuid);

-- An invalid decision value is rejected.
select throws_ok(
  format($sql$select public.decide_approval(%L, 'bogus', null)$sql$, :'workshop1_id'::uuid),
  'decision must be approve, decline or request_changes',
  'an unknown decision value is rejected'
);

-- Declining without a reason is rejected.
select throws_ok(
  format($sql$select public.decide_approval(%L, 'decline', null)$sql$, :'workshop2_id'::uuid),
  'a reason is required to decline or request changes',
  'declining without a reason is rejected'
);

-- Requesting changes without a reason is rejected.
select throws_ok(
  format($sql$select public.decide_approval(%L, 'request_changes', '  ')$sql$, :'workshop3_id'::uuid),
  'a reason is required to decline or request changes',
  'requesting changes with a blank reason is rejected'
);

-- Approving publishes the event.
select public.decide_approval(:'workshop1_id'::uuid, 'approve', null);

select is(
  (select status::text from public.events where id = :'workshop1_id'::uuid),
  'published',
  'approving publishes the event'
);

select is(
  (select status::text from public.approvals where event_id = :'workshop1_id'::uuid),
  'approved',
  'the approval record is marked approved'
);

select is(
  (select decided_by from public.approvals where event_id = :'workshop1_id'::uuid),
  :'organizer_id'::uuid,
  'the approval record notes who decided'
);

-- Declining keeps the event unpublished and records the note.
select public.decide_approval(:'workshop2_id'::uuid, 'decline', 'no corresponde para faro.');

select is(
  (select status::text from public.events where id = :'workshop2_id'::uuid),
  'rejected',
  'declining marks the event rejected'
);

select is(
  (select reason from public.approvals where event_id = :'workshop2_id'::uuid),
  'no corresponde para faro.',
  'the decline note is recorded'
);

-- Requesting changes leaves the event pending_approval but records the note.
select public.decide_approval(:'workshop3_id'::uuid, 'request_changes', 'sumá el cupo máximo.');

select is(
  (select status::text from public.events where id = :'workshop3_id'::uuid),
  'pending_approval',
  'requesting changes leaves the event pending_approval'
);

select is(
  (select status::text from public.approvals where event_id = :'workshop3_id'::uuid),
  'changes_requested',
  'the approval record is marked changes_requested'
);

select is(
  (select reason from public.approvals where event_id = :'workshop3_id'::uuid),
  'sumá el cupo máximo.',
  'the request-changes note is recorded'
);

-- An already-decided proposal cannot be decided again.
select throws_ok(
  format($sql$select public.decide_approval(%L, 'approve', null)$sql$, :'workshop1_id'::uuid),
  'this proposal was already decided',
  'an already-approved proposal cannot be approved again'
);

select throws_ok(
  format($sql$select public.decide_approval(%L, 'approve', null)$sql$, :'workshop2_id'::uuid),
  'this proposal was already decided',
  'an already-declined proposal cannot be approved instead'
);

-- A proposal still pending changes can still be decided (not a terminal state).
select public.decide_approval(:'workshop3_id'::uuid, 'approve', null);
select is(
  (select status::text from public.events where id = :'workshop3_id'::uuid),
  'published',
  'a proposal with requested changes can still be approved afterward'
);

call test_helpers.clear_authentication();

-- An admin can decide too, not just an organizer.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'member_id'::uuid, 'workshop', 'taller cuatro', now() + interval '6 days', 10, 'pending_approval')
returning id as workshop4_id \gset
insert into public.approvals (event_id, status) values (:'workshop4_id'::uuid, 'pending');

call test_helpers.authenticate_as(:'admin_id'::uuid);
select public.decide_approval(:'workshop4_id'::uuid, 'approve', null);
select is(
  (select status::text from public.events where id = :'workshop4_id'::uuid),
  'published',
  'an admin can approve a proposal too'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
