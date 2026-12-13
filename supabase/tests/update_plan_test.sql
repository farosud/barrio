-- Ticket 013: update_plan() - who may edit (host/co-host/organizer/admin,
-- never a plain member), the going-count guard on max_people, location
-- type/online_url rules, repeat-copy isolation, the type-change permission
-- re-evaluation (using the HOST's role), terminal statuses, and the
-- in-app notification fan-out. Uses a unique community slug
-- ('faro-test-013') - never the seeded 'faro' or the shared 'faro-test'.
begin;
select plan(22);

select test_helpers.create_community('faro-test-013') as faro_id \gset

select test_helpers.create_user('host013') as host_id \gset
select test_helpers.create_user('cohost013') as cohost_id \gset
select test_helpers.create_user('member013') as member_id \gset
select test_helpers.create_user('outsider013') as outsider_id \gset
select test_helpers.create_user('organizer013') as organizer_id \gset
select test_helpers.create_user('goer013') as goer_id \gset
select test_helpers.create_user('goer2013') as goer2_id \gset
select test_helpers.create_user('maybe013') as maybe_id \gset
select test_helpers.create_user('waiter013') as waiter_id \gset
select test_helpers.create_user('invitee013') as invitee_id \gset
select test_helpers.create_user('pendinginvitee013') as pending_invitee_id \gset

select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'organizer_id'::uuid, 'organizer');
select test_helpers.add_membership(:'faro_id'::uuid, :'goer_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'goer2_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'maybe_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'waiter_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'invitee_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'pending_invitee_id'::uuid, 'member');

insert into public.events (community_id, host_id, type, title, start_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'asado original', now() + interval '3 days', 2, 'published', 'in_person', 'cowork centro')
returning id as event_id \gset

insert into public.approvals (event_id, status) values (:'event_id'::uuid, 'not_required');
insert into public.event_cohosts (event_id, user_id) values (:'event_id'::uuid, :'cohost_id'::uuid);

insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'goer_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'goer2_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status) values (:'event_id'::uuid, :'maybe_id'::uuid, 'maybe');
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'event_id'::uuid, :'waiter_id'::uuid, 'waitlist', 1);
insert into public.event_invites (event_id, user_id, status, reason) values (:'event_id'::uuid, :'invitee_id'::uuid, 'visible', 'te puede gustar');
insert into public.event_invites (event_id, user_id, status, reason) values (:'event_id'::uuid, :'pending_invitee_id'::uuid, 'pending', 'te puede gustar');

-- A second occurrence of the same weekly repeat, sharing a repeat_group_id.
select gen_random_uuid() as group_id \gset
update public.events set repeat_group_id = :'group_id'::uuid where id = :'event_id'::uuid;
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, location_type, address, repeat_group_id)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'asado original', now() + interval '10 days', 2, 'published', 'in_person', 'cowork centro', :'group_id'::uuid)
returning id as sibling_id \gset
insert into public.approvals (event_id, status) values (:'sibling_id'::uuid, 'not_required');

-- A plain member who neither hosts nor co-hosts cannot edit.
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(
  format(
    $sql$select public.update_plan(p_event_id => %L, p_title => 'intento ajeno', p_description => null,
      p_type => 'casual_meetup', p_start_at => now() + interval '3 days', p_end_at => null,
      p_location_type => 'in_person', p_max_people => 2, p_address => 'otro lugar')$sql$,
    :'event_id'::uuid
  ),
  'only the host, a co-host, or an organizer/admin can edit this event',
  'a plain member who neither hosts nor co-hosts cannot edit'
);
call test_helpers.clear_authentication();

-- An outsider (not even a community member) cannot edit either.
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(
  format(
    $sql$select public.update_plan(p_event_id => %L, p_title => 'intento de afuera', p_description => null,
      p_type => 'casual_meetup', p_start_at => now() + interval '3 days', p_end_at => null,
      p_location_type => 'in_person', p_max_people => 2, p_address => 'otro lugar')$sql$,
    :'event_id'::uuid
  ),
  'only the host, a co-host, or an organizer/admin can edit this event',
  'an outsider cannot edit'
);
call test_helpers.clear_authentication();

-- The host edits title/description/place; the sibling occurrence is untouched.
call test_helpers.authenticate_as(:'host_id'::uuid);
select is(
  (select title from public.update_plan(
    p_event_id => :'event_id'::uuid, p_title => 'asado editado', p_description => 'con changuito',
    p_type => 'casual_meetup', p_start_at => now() + interval '3 days', p_end_at => null,
    p_location_type => 'in_person', p_max_people => 2, p_address => 'cowork centro, otra sala'
  )),
  'asado editado',
  'the host edits the title'
);

select is(
  (select title from public.events where id = :'sibling_id'::uuid),
  'asado original',
  'editing one occurrence of a weekly repeat leaves the sibling occurrence unchanged'
);

-- Notifications fan out to going/maybe/waitlist RSVPs and visible scout
-- invitees only - never a pending (never-shown) invitee. Checked right
-- after this one edit, before any later edit in this test adds more -
-- clear_authentication() first, since notifications' own RLS ("read own
-- notifications only") would otherwise hide every row but the host's own.
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.notifications where user_id = :'goer_id'::uuid and type = 'event_changed'),
  1,
  'the going RSVP gets an event_changed notification'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'maybe_id'::uuid and type = 'event_changed'),
  1,
  'the maybe RSVP gets an event_changed notification'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'waiter_id'::uuid and type = 'event_changed'),
  1,
  'the waitlisted RSVP gets an event_changed notification'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'invitee_id'::uuid and type = 'event_changed'),
  1,
  'the invitee whose scout invite is already visible gets an event_changed notification'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'pending_invitee_id'::uuid and type = 'event_changed'),
  0,
  'an invitee whose scout invite is still pending (never shown the event) gets no notification'
);

-- Lowering max_people below the going count (2 "going" right now, goer and
-- goer2) is refused - 1 is itself a valid max_people value, so this also
-- confirms the going-count guard fires before the plain range check.
call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format(
    $sql$select public.update_plan(p_event_id => %L, p_title => 'asado editado', p_description => null,
      p_type => 'casual_meetup', p_start_at => now() + interval '3 days', p_end_at => null,
      p_location_type => 'in_person', p_max_people => 1, p_address => 'cowork centro')$sql$,
    :'event_id'::uuid
  ),
  'max_people cannot be lower than the number of members already going (2)',
  'lowering max_people below the going count is refused'
);

-- A co-host can edit too.
call test_helpers.clear_authentication();
call test_helpers.authenticate_as(:'cohost_id'::uuid);
select is(
  (select max_people from public.update_plan(
    p_event_id => :'event_id'::uuid, p_title => 'asado editado', p_description => null,
    p_type => 'casual_meetup', p_start_at => now() + interval '3 days', p_end_at => null,
    p_location_type => 'in_person', p_max_people => 5, p_address => 'cowork centro'
  )),
  5,
  'a co-host can edit the event'
);
call test_helpers.clear_authentication();

-- An organizer can edit a plan they neither host nor co-host.
call test_helpers.authenticate_as(:'organizer_id'::uuid);
select is(
  (select address from public.update_plan(
    p_event_id => :'event_id'::uuid, p_title => 'asado editado', p_description => null,
    p_type => 'casual_meetup', p_start_at => now() + interval '3 days', p_end_at => null,
    p_location_type => 'in_person', p_max_people => 5, p_address => 'plaza independencia'
  )),
  'plaza independencia',
  'an organizer can edit a plan they do not host'
);
call test_helpers.clear_authentication();

-- Switching to online without a link is rejected; with a valid link it saves.
call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format(
    $sql$select public.update_plan(p_event_id => %L, p_title => 'asado editado', p_description => null,
      p_type => 'casual_meetup', p_start_at => now() + interval '3 days', p_end_at => null,
      p_location_type => 'online', p_max_people => 5)$sql$,
    :'event_id'::uuid
  ),
  'a valid http(s) online_url is required for online or hybrid events',
  'switching to online without a link is rejected'
);

select public.update_plan(
  p_event_id => :'event_id'::uuid, p_title => 'asado editado', p_description => null,
  p_type => 'casual_meetup', p_start_at => now() + interval '3 days', p_end_at => null,
  p_location_type => 'online', p_max_people => 5, p_online_url => 'https://meet.example/editado'
);

select is(
  (select online_url from public.event_online_links where event_id = :'event_id'::uuid),
  'https://meet.example/editado',
  'switching to online with a valid link saves the online_url row'
);

-- Switching back to in_person removes the stale online link row.
select public.update_plan(
  p_event_id => :'event_id'::uuid, p_title => 'asado editado', p_description => null,
  p_type => 'casual_meetup', p_start_at => now() + interval '3 days', p_end_at => null,
  p_location_type => 'in_person', p_max_people => 5, p_address => 'cowork centro'
);

select is(
  (select count(*)::int from public.event_online_links where event_id = :'event_id'::uuid),
  0,
  'switching back to in_person removes the event_online_links row'
);

-- Changing the type to one the HOST (a plain member) cannot propose is rejected.
select throws_ok(
  format(
    $sql$select public.update_plan(p_event_id => %L, p_title => 'asado editado', p_description => null,
      p_type => 'home', p_start_at => now() + interval '3 days', p_end_at => null,
      p_location_type => 'in_person', p_max_people => 5, p_address => 'cowork centro')$sql$,
    :'event_id'::uuid
  ),
  'the host cannot propose this event type',
  'changing to a type the host''s role cannot propose at all is rejected'
);

-- Changing the type to one that needs approval for the host sends a
-- published event back to pending_approval, resetting the approvals row.
update public.approvals set status = 'not_required', decided_by = :'organizer_id'::uuid, decided_at = now(), reason = 'ok' where event_id = :'event_id'::uuid;

select is(
  (select status::text from public.update_plan(
    p_event_id => :'event_id'::uuid, p_title => 'asado editado', p_description => null,
    p_type => 'workshop', p_start_at => now() + interval '3 days', p_end_at => null,
    p_location_type => 'in_person', p_max_people => 5, p_address => 'cowork centro'
  )),
  'pending_approval',
  'changing to a type that needs approval for the host sends a published event back to pending_approval'
);

select is(
  (select status::text from public.approvals where event_id = :'event_id'::uuid),
  'pending',
  'the approvals row is reset to pending'
);

select is(
  (select decided_by from public.approvals where event_id = :'event_id'::uuid),
  null,
  'the stale decided_by is cleared when the approval resets to pending'
);

-- Changing back to a type that publishes immediately for the host republishes it.
select is(
  (select status::text from public.update_plan(
    p_event_id => :'event_id'::uuid, p_title => 'asado editado', p_description => null,
    p_type => 'casual_meetup', p_start_at => now() + interval '3 days', p_end_at => null,
    p_location_type => 'in_person', p_max_people => 5, p_address => 'cowork centro'
  )),
  'published',
  'changing back to a type that publishes immediately republishes the event'
);

select is(
  (select status::text from public.approvals where event_id = :'event_id'::uuid),
  'not_required',
  'the approvals row is reset to not_required'
);

call test_helpers.clear_authentication();

-- A rejected event can no longer be edited.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status, location_type, address)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'rechazado', now() + interval '3 days', 5, 'rejected', 'in_person', 'cowork centro')
returning id as rejected_id \gset

call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(
  format(
    $sql$select public.update_plan(p_event_id => %L, p_title => 'ya no', p_description => null,
      p_type => 'casual_meetup', p_start_at => now() + interval '3 days', p_end_at => null,
      p_location_type => 'in_person', p_max_people => 5, p_address => 'cowork centro')$sql$,
    :'rejected_id'::uuid
  ),
  'this event can no longer be edited',
  'a rejected event can no longer be edited'
);
call test_helpers.clear_authentication();

select * from finish();
rollback;
