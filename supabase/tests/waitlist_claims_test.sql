-- Ticket P0G-14: timed waitlist offers and the 24h "¿seguís yendo?" ask.
-- See docs/tickets/p0g-14-waitlist-claims.md for the full state machine.
-- Unique fixture slug ('faro-test-p0g14'), never 'faro' or 'faro-test'.
begin;
select plan(48);

select test_helpers.create_community('faro-test-p0g14') as faro_id \gset

-- ---------------------------------------------------------------------
-- Grants and RLS
-- ---------------------------------------------------------------------

select is(
  has_function_privilege('authenticated', 'public.sync_event_waitlist(uuid, timestamptz)', 'execute'),
  true,
  'authenticated can execute sync_event_waitlist (on-demand per-plan check)'
);
select is(
  has_function_privilege('authenticated', 'public.claim_waitlist_offer(uuid)', 'execute'),
  true,
  'authenticated can execute claim_waitlist_offer ("lo quiero")'
);
select is(
  has_function_privilege('authenticated', 'public.answer_going_confirmation(uuid, text)', 'execute'),
  true,
  'authenticated can execute answer_going_confirmation ("sí"/"no")'
);
select is(
  has_function_privilege('anon', 'public.sync_event_waitlist(uuid, timestamptz)', 'execute'),
  false,
  'anon cannot execute sync_event_waitlist'
);
select is(
  has_function_privilege('anon', 'public.claim_waitlist_offer(uuid)', 'execute'),
  false,
  'anon cannot execute claim_waitlist_offer'
);
select is(
  has_function_privilege('authenticated', 'public._apply_rsvp(uuid, uuid, public.rsvp_status, boolean)', 'execute'),
  false,
  '_apply_rsvp is internal only - authenticated cannot call it directly'
);
select is(
  has_function_privilege('anon', 'public._apply_rsvp(uuid, uuid, public.rsvp_status, boolean)', 'execute'),
  false,
  '_apply_rsvp is internal only - anon cannot call it either'
);
select is(
  has_function_privilege('authenticated', 'public.run_waitlist_cron(timestamptz)', 'execute'),
  false,
  'authenticated cannot execute run_waitlist_cron (job-only)'
);
select is(
  has_function_privilege('service_role', 'public.run_waitlist_cron(timestamptz)', 'execute'),
  true,
  'service_role can execute run_waitlist_cron'
);

select test_helpers.create_user('p0g14rls_a') as rls_a \gset
select test_helpers.create_user('p0g14rls_b') as rls_b \gset
select test_helpers.add_membership(:'faro_id'::uuid, :'rls_a'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'rls_b'::uuid, 'member');
update public.users set email_verified_at = now() where id in (:'rls_a'::uuid, :'rls_b'::uuid);

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'rls_a'::uuid, 'casual_meetup', 'rls fixture', now() + interval '2 days', 1, 'published')
returning id as rls_event_id \gset

insert into public.rsvps (event_id, user_id, status) values (:'rls_event_id'::uuid, :'rls_a'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'rls_event_id'::uuid, :'rls_b'::uuid, 'waitlist', 1)
  returning id as rls_b_rsvp \gset

insert into public.waitlist_offers (event_id, rsvp_id, user_id, expires_at)
values (:'rls_event_id'::uuid, :'rls_b_rsvp'::uuid, :'rls_b'::uuid, now() + interval '6 hours')
returning id as rls_offer_id \gset

call test_helpers.authenticate_as(:'rls_a'::uuid);
select is(
  (select count(*)::int from public.waitlist_offers where id = :'rls_offer_id'::uuid),
  0,
  'a member cannot read another member''s waitlist offer'
);
select throws_ok(
  format($sql$insert into public.waitlist_offers (event_id, rsvp_id, user_id, expires_at) values (%L, %L, %L, now())$sql$,
    :'rls_event_id'::uuid, :'rls_b_rsvp'::uuid, :'rls_a'::uuid),
  'new row violates row-level security policy for table "waitlist_offers"',
  'a member cannot insert a waitlist offer row directly'
);
call test_helpers.clear_authentication();

call test_helpers.authenticate_as(:'rls_b'::uuid);
select is(
  (select count(*)::int from public.waitlist_offers where id = :'rls_offer_id'::uuid),
  1,
  'a member can read their own waitlist offer'
);
call test_helpers.clear_authentication();

-- ---------------------------------------------------------------------
-- Offer state machine: create, idempotent re-sync, claim, double-claim,
-- expire, demote to the back of the queue, offer the next person.
-- ---------------------------------------------------------------------

select test_helpers.create_user('p0g14host') as host_id \gset
select test_helpers.create_user('p0g14first') as first_id \gset
select test_helpers.create_user('p0g14second') as second_id \gset
select test_helpers.add_membership(:'faro_id'::uuid, :'host_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'first_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'second_id'::uuid, 'member');
update public.users set email_verified_at = now() where id in (:'host_id'::uuid, :'first_id'::uuid, :'second_id'::uuid);

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'oferta de lugar', now() + interval '2 days', 1, 'published')
returning id as offer_event_id \gset

insert into public.rsvps (event_id, user_id, status) values (:'offer_event_id'::uuid, :'host_id'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'offer_event_id'::uuid, :'first_id'::uuid, 'waitlist', 1)
  returning id as first_rsvp \gset
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'offer_event_id'::uuid, :'second_id'::uuid, 'waitlist', 2)
  returning id as second_rsvp \gset

-- Host leaves - the one seat frees. The earliest-queued member (first_id)
-- gets an offer, not an instant promotion.
call test_helpers.authenticate_as(:'host_id'::uuid);
select public.set_rsvp(:'offer_event_id'::uuid, 'not_going');
call test_helpers.clear_authentication();

select is(
  (select status::text from public.rsvps where id = :'first_rsvp'::uuid),
  'waitlist',
  'first_id stays "waitlist" - the seat opened a claim offer, not a promotion'
);
select is(
  (select count(*)::int from public.waitlist_offers where rsvp_id = :'first_rsvp'::uuid and status = 'pending'),
  1,
  'first_id has exactly one pending offer'
);
select is(
  (select count(*)::int from public.waitlist_offers where rsvp_id = :'second_rsvp'::uuid),
  0,
  'second_id has no offer yet - only one seat freed'
);

-- Idempotent: syncing again with nothing changed creates/expires nothing.
select is(
  (select offers_created from public.sync_event_waitlist(:'offer_event_id'::uuid, now())),
  0,
  'sync_event_waitlist is a no-op the second time: no new offers'
);
select is(
  (select offers_expired from public.sync_event_waitlist(:'offer_event_id'::uuid, now())),
  0,
  'sync_event_waitlist is a no-op the second time: nothing expired either'
);

-- A claimed offer cannot be claimed twice.
call test_helpers.authenticate_as(:'first_id'::uuid);
select is(
  (public.claim_waitlist_offer(
    (select id from public.waitlist_offers where rsvp_id = :'first_rsvp'::uuid and status = 'pending')
  )).status::text,
  'going',
  'first_id claims the offer and becomes going'
);
select throws_ok(
  format($sql$select public.claim_waitlist_offer(%L)$sql$,
    (select id from public.waitlist_offers where rsvp_id = :'first_rsvp'::uuid)),
  'this offer was already claimed or is no longer available',
  'claiming the same offer again fails'
);
call test_helpers.clear_authentication();

-- Claiming an offer that is not yours fails too.
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'offer_event_id'::uuid, :'rls_a'::uuid, 'waitlist', 3)
  returning id as rls_a_rsvp \gset
insert into public.waitlist_offers (event_id, rsvp_id, user_id, expires_at)
values (:'offer_event_id'::uuid, :'rls_a_rsvp'::uuid, :'rls_a'::uuid, now() + interval '6 hours')
returning id as rls_a_offer \gset

call test_helpers.authenticate_as(:'rls_b'::uuid);
select throws_ok(
  format($sql$select public.claim_waitlist_offer(%L)$sql$, :'rls_a_offer'::uuid),
  'this offer does not exist or is not yours',
  'claiming someone else''s offer fails'
);
call test_helpers.clear_authentication();
delete from public.waitlist_offers where id = :'rls_a_offer'::uuid;
delete from public.rsvps where id = :'rls_a_rsvp'::uuid;

-- Leaving the waitlist outright cancels a still-pending offer (not just
-- lets it expire) so the next person does not have to wait out the clock.
-- At this point second_id (waitlist, position 2, no offer - first_id just
-- claimed the one seat) is still on offer_event_id's waitlist; add a third
-- person behind them, give second_id an offer by freeing first_id's seat
-- again, then have second_id leave outright instead of claiming it.
call test_helpers.authenticate_as(:'first_id'::uuid);
select public.set_rsvp(:'offer_event_id'::uuid, 'not_going');
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.waitlist_offers where rsvp_id = :'second_rsvp'::uuid and status = 'pending'),
  1,
  'second_id gets its own offer once the next seat frees'
);

call test_helpers.authenticate_as(:'second_id'::uuid);
select public.set_rsvp(:'offer_event_id'::uuid, 'not_going');
call test_helpers.clear_authentication();

select is(
  (select status::text from public.waitlist_offers where rsvp_id = :'second_rsvp'::uuid order by offered_at desc limit 1),
  'cancelled',
  'leaving the waitlist outright cancels the pending offer rather than letting it expire'
);

-- ---------------------------------------------------------------------
-- Dedicated, isolated scenario: an offer expires unclaimed, is demoted to
-- the back of the queue, and the *next* person (not the same one again)
-- gets a fresh offer - spec 3.6's "move to the next person and repeat".
-- A single going host holds the one seat throughout, so there is exactly
-- one vacancy cycling through the three waitlisted members in order.
-- ---------------------------------------------------------------------

select test_helpers.create_user('p0g14queuea') as queue_a \gset
select test_helpers.create_user('p0g14queueb') as queue_b \gset
select test_helpers.create_user('p0g14queuec') as queue_c \gset
select test_helpers.create_user('p0g14queuehost') as queue_host \gset
select test_helpers.add_membership(:'faro_id'::uuid, :'queue_a'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'queue_b'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'queue_c'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'queue_host'::uuid, 'member');
update public.users set email_verified_at = now() where id in (:'queue_a'::uuid, :'queue_b'::uuid, :'queue_c'::uuid, :'queue_host'::uuid);

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'queue_host'::uuid, 'casual_meetup', 'cola de espera', now() + interval '2 days', 1, 'published')
returning id as queue_event_id \gset

insert into public.rsvps (event_id, user_id, status) values (:'queue_event_id'::uuid, :'queue_host'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'queue_event_id'::uuid, :'queue_a'::uuid, 'waitlist', 1)
  returning id as queue_a_rsvp \gset
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'queue_event_id'::uuid, :'queue_b'::uuid, 'waitlist', 2)
  returning id as queue_b_rsvp \gset
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'queue_event_id'::uuid, :'queue_c'::uuid, 'waitlist', 3)
  returning id as queue_c_rsvp \gset

-- The host leaves once, for good - the one seat is now spoken for by the
-- queue, not by anyone claiming "going" again, so it stays open the whole
-- time offers cycle through A, then B.
call test_helpers.authenticate_as(:'queue_host'::uuid);
select public.set_rsvp(:'queue_event_id'::uuid, 'not_going');
call test_helpers.clear_authentication();

select is(
  (select count(*)::int from public.waitlist_offers where rsvp_id = :'queue_a_rsvp'::uuid and status = 'pending'),
  1,
  'queue_a (earliest) gets the offer first'
);

select * from public.sync_event_waitlist(
  :'queue_event_id'::uuid,
  (select expires_at + interval '1 second' from public.waitlist_offers where rsvp_id = :'queue_a_rsvp'::uuid and status = 'pending')
) \gset queue_sync_

select is(:'queue_sync_offers_expired'::int, 1, 'queue_a''s unclaimed offer expires');
select is(:'queue_sync_offers_created'::int, 1, 'and exactly one new offer is created in the same pass');
select is(
  (select status::text from public.waitlist_offers where rsvp_id = :'queue_a_rsvp'::uuid order by offered_at desc limit 1),
  'expired',
  'queue_a''s offer is marked expired'
);
select is(
  (select count(*)::int from public.waitlist_offers where rsvp_id = :'queue_b_rsvp'::uuid and status = 'pending'),
  1,
  'queue_b - the next person in line - gets the fresh offer, not queue_a again'
);
select is(
  (select count(*)::int from public.waitlist_offers where rsvp_id = :'queue_c_rsvp'::uuid),
  0,
  'queue_c never got an offer - still only one seat'
);
select cmp_ok(
  (select waitlist_position from public.rsvps where id = :'queue_a_rsvp'::uuid),
  '>',
  (select waitlist_position from public.rsvps where id = :'queue_b_rsvp'::uuid),
  'queue_a was sent behind queue_b after missing its window'
);
select cmp_ok(
  (select waitlist_position from public.rsvps where id = :'queue_a_rsvp'::uuid),
  '>',
  (select waitlist_position from public.rsvps where id = :'queue_c_rsvp'::uuid),
  'queue_a was sent behind queue_c too'
);

-- ---------------------------------------------------------------------
-- A regular "voy" press from a waitlisted member never cuts the queue,
-- and a new "going" request queues behind an existing waitlist even when
-- a seat looks open.
-- ---------------------------------------------------------------------

-- queue_b currently has a pending offer; pressing "voy" directly must still
-- be a no-op - only claim_waitlist_offer() may promote them.
call test_helpers.authenticate_as(:'queue_b'::uuid);
select is((public.set_rsvp(:'queue_event_id'::uuid, 'going')).status::text, 'waitlist', 'pressing "voy" while waitlisted is a no-op, even with an active offer out');
call test_helpers.clear_authentication();

select test_helpers.create_user('p0g14latecomer') as latecomer_id \gset
select test_helpers.add_membership(:'faro_id'::uuid, :'latecomer_id'::uuid, 'member');
update public.users set email_verified_at = now() where id = :'latecomer_id'::uuid;

call test_helpers.authenticate_as(:'latecomer_id'::uuid);
select is(
  (public.set_rsvp(:'queue_event_id'::uuid, 'going')).status::text,
  'waitlist',
  'a brand-new "going" request queues behind the existing waitlist instead of grabbing the open seat'
);
call test_helpers.clear_authentication();

-- ---------------------------------------------------------------------
-- "¿seguís yendo?" - created only with a nonempty waitlist, answered
-- "sí"/"no", and the two timeout outcomes (demote vs. kept).
-- ---------------------------------------------------------------------

select test_helpers.create_user('p0g14goingyes') as going_yes \gset
select test_helpers.create_user('p0g14goingno') as going_no \gset
select test_helpers.create_user('p0g14goingsilent') as going_silent \gset
select test_helpers.create_user('p0g14goingalone') as going_alone \gset
select test_helpers.create_user('p0g14waiter') as waiter_id \gset
select test_helpers.add_membership(:'faro_id'::uuid, :'going_yes'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'going_no'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'going_silent'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'going_alone'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'waiter_id'::uuid, 'member');
update public.users set email_verified_at = now()
  where id in (:'going_yes'::uuid, :'going_no'::uuid, :'going_silent'::uuid, :'going_alone'::uuid, :'waiter_id'::uuid);

-- Plan A: starts in 20h (inside the 24h window), has a waitlist.
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'going_yes'::uuid, 'casual_meetup', 'plan con espera', now() + interval '20 hours', 3, 'published')
returning id as plan_a_id \gset

insert into public.rsvps (event_id, user_id, status) values
  (:'plan_a_id'::uuid, :'going_yes'::uuid, 'going'),
  (:'plan_a_id'::uuid, :'going_no'::uuid, 'going'),
  (:'plan_a_id'::uuid, :'going_silent'::uuid, 'going');
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'plan_a_id'::uuid, :'waiter_id'::uuid, 'waitlist', 1)
  returning id as waiter_rsvp \gset

-- Plan B: starts in 20h too, but nobody is waitlisted - no prompt should
-- ever be created for it (spec 3.9: no seat pressure, don't bother anyone).
insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'going_alone'::uuid, 'casual_meetup', 'plan sin espera', now() + interval '20 hours', 10, 'published')
returning id as plan_b_id \gset
insert into public.rsvps (event_id, user_id, status) values (:'plan_b_id'::uuid, :'going_alone'::uuid, 'going')
  returning id as alone_rsvp \gset

select * from public.run_waitlist_cron(now()) \gset first_cron_

select is(:'first_cron_prompts_created'::int, 3, 'run_waitlist_cron asks every going member on plan A, and only plan A');
select is(
  (select count(*)::int from public.going_confirmation_prompts where rsvp_id = :'alone_rsvp'::uuid),
  0,
  'plan B (no waitlist) never gets a confirmation prompt'
);

-- Idempotent: running the cron again right away creates nothing new.
select * from public.run_waitlist_cron(now()) \gset second_cron_
select is(:'second_cron_prompts_created'::int, 0, 'run_waitlist_cron is idempotent: no duplicate prompts on a second run');
select is(:'second_cron_offers_created'::int, 0, 'run_waitlist_cron is idempotent: no duplicate offers on a second run');

-- "sí": nothing changes.
call test_helpers.authenticate_as(:'going_yes'::uuid);
select is(
  (public.answer_going_confirmation(
    (select id from public.going_confirmation_prompts where user_id = :'going_yes'::uuid),
    'yes'
  )).status::text,
  'confirmed',
  '"sí" resolves the prompt as confirmed'
);
call test_helpers.clear_authentication();
select is(
  (select status::text from public.rsvps where event_id = :'plan_a_id'::uuid and user_id = :'going_yes'::uuid),
  'going',
  '"sí" leaves the RSVP exactly as it was'
);

-- "no": frees the seat (normal cancellation), which should offer it to the waiter.
call test_helpers.authenticate_as(:'going_no'::uuid);
select is(
  (public.answer_going_confirmation(
    (select id from public.going_confirmation_prompts where user_id = :'going_no'::uuid),
    'no'
  )).status::text,
  'declined',
  '"no" resolves the prompt as declined'
);
call test_helpers.clear_authentication();
select is(
  (select status::text from public.rsvps where event_id = :'plan_a_id'::uuid and user_id = :'going_no'::uuid),
  'not_going',
  '"no" frees the seat (normal cancellation)'
);
select is(
  (select count(*)::int from public.waitlist_offers where rsvp_id = :'waiter_rsvp'::uuid and status = 'pending'),
  1,
  '"no" triggers the offer flow for the waiter right away'
);

-- Silence past the 4h window, with the waitlist still there at that
-- moment, demotes "going" to "quizás".
select * from public.run_waitlist_cron(
  (select expires_at + interval '1 second' from public.going_confirmation_prompts where user_id = :'going_silent'::uuid)
) \gset expiry_cron_

select is(
  (select status::text from public.going_confirmation_prompts where user_id = :'going_silent'::uuid),
  'expired_to_maybe',
  'silence with a waitlist still there resolves to expired_to_maybe'
);
select is(
  (select status::text from public.rsvps where event_id = :'plan_a_id'::uuid and user_id = :'going_silent'::uuid),
  'maybe',
  'the silent member is moved from going to maybe'
);
select is(:'expiry_cron_prompts_expired_to_maybe'::int, 1, 'run_waitlist_cron reports the demotion');

-- Plan C: a going member and exactly one waitlisted member, so a prompt is
-- sent - but the waitlisted member leaves before the 4h deadline, so by
-- the time it lapses there is no seat pressure any more and nothing changes.
select test_helpers.create_user('p0g14kept') as kept_id \gset
select test_helpers.create_user('p0g14keptwaiter') as kept_waiter \gset
select test_helpers.add_membership(:'faro_id'::uuid, :'kept_id'::uuid, 'member');
select test_helpers.add_membership(:'faro_id'::uuid, :'kept_waiter'::uuid, 'member');
update public.users set email_verified_at = now() where id in (:'kept_id'::uuid, :'kept_waiter'::uuid);

insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
values (:'faro_id'::uuid, :'kept_id'::uuid, 'casual_meetup', 'plan C', now() + interval '20 hours', 1, 'published')
returning id as plan_c_id \gset
insert into public.rsvps (event_id, user_id, status) values (:'plan_c_id'::uuid, :'kept_id'::uuid, 'going')
  returning id as kept_rsvp \gset
insert into public.rsvps (event_id, user_id, status, waitlist_position) values (:'plan_c_id'::uuid, :'kept_waiter'::uuid, 'waitlist', 1);

select public.run_waitlist_cron(now());
select is(
  (select count(*)::int from public.going_confirmation_prompts where rsvp_id = :'kept_rsvp'::uuid),
  1,
  'plan C gets a prompt too, while it still has a waitlist'
);

-- The waitlisted member leaves on their own before answering.
call test_helpers.authenticate_as(:'kept_waiter'::uuid);
select public.set_rsvp(:'plan_c_id'::uuid, 'not_going');
call test_helpers.clear_authentication();

select * from public.run_waitlist_cron(
  (select expires_at + interval '1 second' from public.going_confirmation_prompts where rsvp_id = :'kept_rsvp'::uuid)
) \gset kept_cron_

select is(
  (select status::text from public.going_confirmation_prompts where rsvp_id = :'kept_rsvp'::uuid),
  'expired_kept',
  'no waitlist left by the deadline resolves to expired_kept'
);
select is(
  (select status::text from public.rsvps where id = :'kept_rsvp'::uuid),
  'going',
  'kept_id is still going - nothing changed'
);
select is(:'kept_cron_prompts_expired_kept'::int, 1, 'run_waitlist_cron reports the kept outcome');

select * from finish();
rollback;
