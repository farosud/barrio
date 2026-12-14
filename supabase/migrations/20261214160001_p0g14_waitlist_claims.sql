-- Ticket P0G-14: timed waitlist offers + 24h "¿seguís yendo?" confirmation
-- (spec 3.6/3.9). Replaces set_rsvp()'s old "a freed seat instantly
-- promotes the earliest waitlisted member" with a 6-hour claim window, and
-- adds an optional 24h-before "are you still going?" ask that frees a
-- "going" seat (to "maybe") after 4 hours of silence, but only when the
-- plan actually has a waitlist.
--
-- State machine (also documented in docs/tickets/p0g-14-waitlist-claims.md):
--   waitlist_offers.status:        pending -> claimed | expired | cancelled
--   going_confirmation_prompts.status: pending -> confirmed | declined | expired_to_maybe | expired_kept
--
-- Every write here is security definer, idempotent, and takes the event
-- row's own lock first (select ... for update) before touching rsvps,
-- waitlist_offers or going_confirmation_prompts for that event - the same
-- lock order everywhere avoids a deadlock between two of these functions
-- racing on the same plan.

-- One open offer at a time per waitlisted RSVP (the partial unique index
-- below), 6 hours to claim it. A person can have several offers over time
-- (one per vacancy they were next in line for), just never two pending
-- ones at once.
create table public.waitlist_offers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  rsvp_id uuid not null references public.rsvps (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'claimed', 'expired', 'cancelled')),
  offered_at timestamptz not null default now(),
  expires_at timestamptz not null,
  resolved_at timestamptz,
  constraint waitlist_offers_resolved_consistency check (
    (status = 'pending' and resolved_at is null) or (status <> 'pending' and resolved_at is not null)
  )
);

create index waitlist_offers_event_status_idx on public.waitlist_offers (event_id, status);
create index waitlist_offers_user_idx on public.waitlist_offers (user_id);
-- "only one active offer per seat at a time": a waitlisted RSVP can never
-- have two pending offers outstanding.
create unique index waitlist_offers_one_pending_per_rsvp on public.waitlist_offers (rsvp_id) where status = 'pending';
-- Read by run_waitlist_cron() to find what just went past its 6h window.
create index waitlist_offers_pending_expiry_idx on public.waitlist_offers (expires_at) where status = 'pending';

alter table public.waitlist_offers enable row level security;

-- Own rows only. No insert/update/delete policy for anyone - every write
-- goes through sync_event_waitlist()/claim_waitlist_offer()/
-- run_waitlist_cron(), all security definer, same pattern as
-- rsvp_checkin_tokens (ticket 020).
create policy "waitlist_offers read own"
  on public.waitlist_offers for select
  to authenticated
  using (user_id = auth.uid());

-- One "¿seguís yendo?" ask per RSVP ever (the unique index below) - a
-- member is asked at most once per plan, 4 hours to answer, only ever sent
-- when the plan has a nonempty waitlist at send time.
create table public.going_confirmation_prompts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  rsvp_id uuid not null references public.rsvps (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'declined', 'expired_to_maybe', 'expired_kept')),
  sent_at timestamptz not null default now(),
  expires_at timestamptz not null,
  resolved_at timestamptz,
  unique (rsvp_id),
  constraint going_confirmation_prompts_resolved_consistency check (
    (status = 'pending' and resolved_at is null) or (status <> 'pending' and resolved_at is not null)
  )
);

create index going_confirmation_prompts_event_status_idx on public.going_confirmation_prompts (event_id, status);
create index going_confirmation_prompts_user_idx on public.going_confirmation_prompts (user_id);
create index going_confirmation_prompts_pending_expiry_idx on public.going_confirmation_prompts (expires_at) where status = 'pending';

alter table public.going_confirmation_prompts enable row level security;

create policy "going_confirmation_prompts read own"
  on public.going_confirmation_prompts for select
  to authenticated
  using (user_id = auth.uid());

-- Two new in-app-only notification kinds join ticket 021's "always shown,
-- no switch" family (cohost_added, announcement, ...) - see
-- lib/notifications/types.ts's InboxNotificationType. notifications.type is
-- plain text, so nothing here needs a migration to notification_preferences
-- or notification_preference_type(): a type that never appears in either's
-- fixed list defaults to "on" everywhere (in-app, push) and is skipped by
-- the email job the same way scout_invite already is (missing preference
-- key => falsy => skippedByPreference, marked emailed_at, never sent).
--   waitlist_offer             - "se liberó un lugar", the claim window opened
--   going_confirmation_expired - silently moved from "going" to "quizás"
--     after 4 hours of silence on a "¿seguís yendo?" ask

-- The one place that creates or tops up pending offers for one event, and
-- expires whatever just passed its 6h window (demoting that person to the
-- back of the queue so the *next* waitlisted member gets the next vacancy -
-- spec 3.6's "move to the next person and repeat"). Idempotent: run it
-- twice in a row with nothing changed in between and the second call does
-- nothing (no new offers - every free seat already has one pending and
-- nobody is past their deadline).
--
-- Called from:
--   - set_rsvp(), the instant a "going" seat frees up or someone leaves the
--     waitlist outright (so an offer goes out immediately, not up to an
--     hour late);
--   - claim_waitlist_offer() and answer_going_confirmation(), after a seat
--     frees that way;
--   - the event detail page, as a cheap per-plan freshness check
--     (app/c/[slug]/events/[eventId]/page.tsx) - lib/waitlist/service.ts's
--     syncEventWaitlist();
--   - run_waitlist_cron() (below), the hourly job and the source of truth.
--
-- Members may call this directly (membership in the plan's own community is
-- enough - it only ever resolves objective queue state, nothing private).
-- The job calls it with no session (auth.uid() is null), which skips that
-- check.
create function public.sync_event_waitlist(
  p_event_id uuid,
  p_now timestamptz default now()
)
returns table (offers_created integer, offers_expired integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  event_row public.events;
  going_count integer;
  pending_count integer;
  to_create integer;
  back_position integer;
  expired_candidate record;
  offer_candidate record;
  new_offer_id uuid;
  created_count integer := 0;
  expired_count integer := 0;
begin
  select * into event_row from public.events where id = p_event_id for update;
  if event_row.id is null then
    offers_created := 0;
    offers_expired := 0;
    return next;
    return;
  end if;

  if caller is not null and not public.is_member_of(event_row.community_id, caller) then
    raise exception 'sync_event_waitlist requires membership in this plan''s community';
  end if;

  -- Only a published, not-yet-cancelled plan can have an active waitlist
  -- worth syncing (cancel_plan_cascade() already clears every waitlist row
  -- and offer along with it has no need to call this).
  if event_row.status <> 'published' then
    offers_created := 0;
    offers_expired := 0;
    return next;
    return;
  end if;

  -- Step 1: expire anything past its 6h window, and send that person to
  -- the back of the line.
  for expired_candidate in
    select o.id, o.rsvp_id
    from public.waitlist_offers o
    where o.event_id = p_event_id and o.status = 'pending' and o.expires_at <= p_now
  loop
    update public.waitlist_offers set status = 'expired', resolved_at = p_now where id = expired_candidate.id;

    select coalesce(max(waitlist_position), 0) + 1 into back_position
      from public.rsvps where event_id = p_event_id and status = 'waitlist';
    update public.rsvps set waitlist_position = back_position, updated_at = p_now
      where id = expired_candidate.rsvp_id and status = 'waitlist';

    expired_count := expired_count + 1;
  end loop;

  -- Step 2: top up offers for any seat that is free right now and has no
  -- pending offer out on it yet. "Free" = going + already-pending-offers <
  -- max_people, so a seat is never claimed by two offers at once.
  select count(*) into going_count from public.rsvps where event_id = p_event_id and status = 'going';
  select count(*) into pending_count from public.waitlist_offers where event_id = p_event_id and status = 'pending';
  to_create := event_row.max_people - going_count - pending_count;

  if to_create > 0 then
    for offer_candidate in
      select r.id as rsvp_id, r.user_id
      from public.rsvps r
      where r.event_id = p_event_id and r.status = 'waitlist'
        and not exists (
          select 1 from public.waitlist_offers o where o.rsvp_id = r.id and o.status = 'pending'
        )
      order by r.waitlist_position asc
      limit to_create
    loop
      insert into public.waitlist_offers (event_id, rsvp_id, user_id, status, offered_at, expires_at)
      values (p_event_id, offer_candidate.rsvp_id, offer_candidate.user_id, 'pending', p_now, p_now + interval '6 hours')
      returning id into new_offer_id;

      -- Keyed by the new offer's own id, not the rsvp: the same person may
      -- get a second (later, separate) offer after a first one expires or
      -- is cancelled, and that second offer must still get its own notice.
      insert into public.notifications (user_id, type, payload, dedupe_key)
      values (
        offer_candidate.user_id, 'waitlist_offer',
        jsonb_build_object('event_id', p_event_id, 'title', event_row.title),
        'waitlist_offer:' || new_offer_id
      )
      on conflict (dedupe_key) do nothing;

      created_count := created_count + 1;
    end loop;
  end if;

  offers_created := created_count;
  offers_expired := expired_count;
  return next;
end;
$$;

revoke execute on function public.sync_event_waitlist(uuid, timestamptz) from public, anon;
grant execute on function public.sync_event_waitlist(uuid, timestamptz) to authenticated, service_role;

-- "lo quiero": the only way a waitlisted member becomes "going" again -
-- _apply_rsvp()'s normal "going" request leaves a waitlisted member on the
-- waitlist on purpose (see that function's comment), so the queue stays
-- fair even if someone mashes the regular RSVP button. This is the one
-- caller that passes p_bypass_waitlist_queue = true, and only after
-- checking the offer is its own, pending and unexpired.
--
-- The offer is only marked 'claimed' *after* confirming the seat actually
-- went to "going" (not back to "waitlist" - the rare race where the last
-- open seat was taken by something else in the same instant): if it did
-- not, the whole call raises and rolls back, leaving the offer exactly as
-- it was (pending, unexpired) so it can still resolve normally.
create function public.claim_waitlist_offer(p_offer_id uuid)
returns public.rsvps
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  offer_row public.waitlist_offers;
  event_row public.events;
  result_row public.rsvps;
begin
  if caller is null then
    raise exception 'claim_waitlist_offer requires an authenticated caller';
  end if;

  select * into offer_row from public.waitlist_offers where id = p_offer_id;
  if offer_row.id is null or offer_row.user_id <> caller then
    raise exception 'this offer does not exist or is not yours';
  end if;

  -- Lock the event first (same order sync_event_waitlist/_apply_rsvp use),
  -- then re-read the offer under lock - it may have just expired underneath
  -- us (the hourly job, or another tab).
  select * into event_row from public.events where id = offer_row.event_id for update;
  select * into offer_row from public.waitlist_offers where id = p_offer_id for update;

  if offer_row.status <> 'pending' then
    raise exception 'this offer was already claimed or is no longer available';
  end if;
  if offer_row.expires_at <= now() then
    raise exception 'this offer expired';
  end if;

  result_row := public._apply_rsvp(offer_row.event_id, caller, 'going', true);

  if result_row.status <> 'going' then
    raise exception 'that seat is no longer available';
  end if;

  update public.waitlist_offers set status = 'claimed', resolved_at = now() where id = offer_row.id;

  return result_row;
end;
$$;

revoke execute on function public.claim_waitlist_offer(uuid) from public, anon;
grant execute on function public.claim_waitlist_offer(uuid) to authenticated;

-- "sí, sigo yendo" / "no, bajo mi lugar". "sí" only resolves the prompt;
-- "no" reuses set_rsvp()'s normal not_going path, which now (see below)
-- syncs the waitlist the moment the seat frees - no need to wait for the
-- hourly job.
create function public.answer_going_confirmation(p_prompt_id uuid, p_answer text)
returns public.going_confirmation_prompts
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  prompt_row public.going_confirmation_prompts;
  event_row public.events;
begin
  if caller is null then
    raise exception 'answer_going_confirmation requires an authenticated caller';
  end if;
  if p_answer not in ('yes', 'no') then
    raise exception 'invalid answer';
  end if;

  select * into prompt_row from public.going_confirmation_prompts where id = p_prompt_id;
  if prompt_row.id is null or prompt_row.user_id <> caller then
    raise exception 'this question does not exist or is not yours';
  end if;

  select * into event_row from public.events where id = prompt_row.event_id for update;
  select * into prompt_row from public.going_confirmation_prompts where id = p_prompt_id for update;

  if prompt_row.status <> 'pending' then
    raise exception 'this question was already answered or resolved';
  end if;

  if p_answer = 'yes' then
    update public.going_confirmation_prompts set status = 'confirmed', resolved_at = now()
      where id = prompt_row.id
      returning * into prompt_row;
  else
    update public.going_confirmation_prompts set status = 'declined', resolved_at = now()
      where id = prompt_row.id
      returning * into prompt_row;
    perform public.set_rsvp(prompt_row.event_id, 'not_going');
  end if;

  return prompt_row;
end;
$$;

revoke execute on function public.answer_going_confirmation(uuid, text) from public, anon;
grant execute on function public.answer_going_confirmation(uuid, text) to authenticated;

-- _apply_rsvp(): the real RSVP state machine, factored out of set_rsvp()
-- (create or replace of the 008/010 function body, same external
-- behaviour) so claim_waitlist_offer() can reuse it with one extra,
-- internal-only escape hatch (p_bypass_waitlist_queue) instead of
-- reimplementing capacity/notification logic. Never exposed directly -
-- revoked from public/anon/authenticated below, same as is_last_admin();
-- the only two callers are set_rsvp() and claim_waitlist_offer(), both of
-- which already resolved p_caller from their own auth.uid(), never from
-- client input.
--
-- Behaviour changes for P0G-14 vs. the old set_rsvp():
--
--   1. A freed "going" seat no longer instantly promotes the earliest
--      waitlisted member. It syncs the waitlist instead (sync_event_
--      waitlist(), above), which opens a 6h claim window for that person
--      rather than making them "going" outright. Leaving the waitlist
--      voluntarily (not via an offer) cancels any pending offer so the
--      next person gets their shot right away instead of waiting out
--      someone else's abandoned 6h window.
--   2. Requesting "going" while already on the waitlist (p_bypass_
--      waitlist_queue = false, i.e. every call through set_rsvp) is a
--      no-op - stays "waitlist", keeps the same position. Promotion only
--      ever happens through claim_waitlist_offer() (p_bypass_waitlist_
--      queue = true), so pressing the regular "voy" button can't cut the
--      queue. Likewise, a *new* "going" request from someone not already
--      waitlisted is sent to the waitlist not only when the event is at
--      capacity, but also whenever a waitlist already exists: a seat
--      sitting open between one offer and the next is not up for grabs to
--      whoever clicks fastest. The bypass only ever lets the waitlisted
--      member the offer was actually made to through, and even then never
--      past max_people (see the comment below).
create function public._apply_rsvp(
  p_event_id uuid,
  p_caller uuid,
  p_status public.rsvp_status,
  p_bypass_waitlist_queue boolean default false
)
returns public.rsvps
language plpgsql
security definer
set search_path = public
as $$
declare
  event_row public.events;
  existing_row public.rsvps;
  effective_status public.rsvp_status;
  is_currently_waitlisted boolean;
  going_count integer;
  next_waitlist_position integer;
  result_row public.rsvps;
  was_newly_going boolean := false;
begin
  if p_caller is null then
    raise exception 'set_rsvp requires an authenticated caller';
  end if;

  if p_status = 'waitlist' then
    raise exception 'waitlist is assigned automatically when an event is full, not requested directly';
  end if;

  if p_status not in ('going', 'maybe', 'not_going', 'cancelled') then
    raise exception 'invalid rsvp status';
  end if;

  select * into event_row from public.events where id = p_event_id for update;
  if event_row.id is null then
    raise exception 'event not found';
  end if;

  if event_row.status <> 'published' then
    raise exception 'this event is not open for RSVPs';
  end if;

  if not exists (
    select 1 from public.memberships
    where community_id = event_row.community_id and user_id = p_caller
  ) then
    raise exception 'only a member of the community can RSVP to this event';
  end if;

  if not exists (select 1 from public.users where id = p_caller and email_verified_at is not null) then
    raise exception 'only a verified member can RSVP';
  end if;

  select * into existing_row from public.rsvps where event_id = p_event_id and user_id = p_caller for update;

  effective_status := p_status;
  is_currently_waitlisted := existing_row.id is not null and existing_row.status = 'waitlist';

  if p_status = 'going' then
    if existing_row.id is not null and existing_row.status = 'going' then
      -- Already going: re-confirming "voy" is always a trivial no-op -
      -- they already hold the seat, so this never re-runs the capacity/
      -- queue checks below (which are only about *acquiring* a seat).
      effective_status := 'going';
    elsif is_currently_waitlisted and not p_bypass_waitlist_queue then
      -- A regular "voy" press from a waitlisted member changes nothing -
      -- see the function comment above.
      effective_status := 'waitlist';
    else
      select count(*) into going_count
        from public.rsvps
        where event_id = p_event_id and status = 'going' and user_id <> p_caller;

      if going_count >= event_row.max_people then
        -- No room, full stop - even the person an offer was made to can't
        -- exceed capacity (the rare race where the last open seat went to
        -- something else in the same instant; claim_waitlist_offer()
        -- treats this outcome as a failed claim).
        effective_status := 'waitlist';
      elsif (not is_currently_waitlisted) and exists (
        select 1 from public.rsvps where event_id = p_event_id and status = 'waitlist'
      ) then
        -- A seat is open but the plan has a waitlist: nobody else gets to
        -- cut ahead of it. (Exempted above: the currently-waitlisted
        -- member bypassing the queue - that is exactly who this waitlist
        -- exists to serve.)
        effective_status := 'waitlist';
      else
        effective_status := 'going';
      end if;
    end if;
  end if;

  if effective_status = 'waitlist' then
    if is_currently_waitlisted then
      next_waitlist_position := existing_row.waitlist_position;
    else
      select coalesce(max(waitlist_position), 0) + 1 into next_waitlist_position
        from public.rsvps where event_id = p_event_id and status = 'waitlist';
    end if;
  else
    next_waitlist_position := null;
  end if;

  was_newly_going := effective_status = 'going' and (existing_row.id is null or existing_row.status <> 'going');

  if existing_row.id is null then
    insert into public.rsvps (event_id, user_id, status, waitlist_position)
      values (p_event_id, p_caller, effective_status, next_waitlist_position)
      returning * into result_row;
  else
    update public.rsvps
      set status = effective_status, waitlist_position = next_waitlist_position, updated_at = now()
      where id = existing_row.id
      returning * into result_row;
  end if;

  if was_newly_going then
    insert into public.notifications (user_id, type, payload, dedupe_key)
    values (
      p_caller, 'rsvp_confirmation',
      jsonb_build_object('event_id', p_event_id, 'rsvp_id', result_row.id),
      'rsvp_confirmation:' || result_row.id
    )
    on conflict (dedupe_key) do nothing;
  end if;

  -- A "going" spot was just freed: cancel any still-pending "¿seguís
  -- yendo?" ask for this same rsvp (now moot) and sync the waitlist, which
  -- opens a fresh 6h offer for the next person instead of promoting
  -- anyone outright.
  if existing_row.id is not null and existing_row.status = 'going' and effective_status <> 'going' then
    update public.going_confirmation_prompts
      set status = 'confirmed', resolved_at = now()
      where rsvp_id = existing_row.id and status = 'pending';
    perform public.sync_event_waitlist(p_event_id, now());
  end if;

  -- Leaving the waitlist outright (not by claiming an offer - effective
  -- status would be 'going' in that case) cancels any pending offer so the
  -- next person in line gets a chance right away.
  if is_currently_waitlisted and effective_status <> 'waitlist' and effective_status <> 'going' then
    update public.waitlist_offers
      set status = 'cancelled', resolved_at = now()
      where rsvp_id = existing_row.id and status = 'pending';
    perform public.sync_event_waitlist(p_event_id, now());
  end if;

  return result_row;
end;
$$;

revoke execute on function public._apply_rsvp(uuid, uuid, public.rsvp_status, boolean) from public, anon, authenticated;

-- set_rsvp(): the public, member-facing entry point - unchanged name and
-- signature from tickets 008/010, so no existing caller (app, MCP, tests)
-- needs to change. Always the non-bypassing path; see _apply_rsvp()'s
-- comment for what that means for a waitlisted member.
create or replace function public.set_rsvp(
  p_event_id uuid,
  p_status public.rsvp_status
)
returns public.rsvps
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'set_rsvp requires an authenticated caller';
  end if;
  return public._apply_rsvp(p_event_id, caller, p_status, false);
end;
$$;

grant execute on function public.set_rsvp(uuid, public.rsvp_status) to authenticated;

-- The hourly job (app/api/cron/waitlist/route.ts via lib/waitlist/job.ts).
-- Source of truth: set_rsvp()/claim_waitlist_offer()/answer_going_
-- confirmation() already react immediately, so most of what this finds has
-- already been handled - it mainly catches drift (an edit that raised
-- max_people, a run that was missed) and is what actually expires anything
-- nobody looked at in time. See docs/tickets/p0g-14-waitlist-claims.md for
-- why hourly granularity means a 6h/4h deadline can run up to ~1h over, and
-- why that is an accepted tradeoff.
create function public.run_waitlist_cron(p_now timestamptz default now())
returns table (
  offers_created integer,
  offers_expired integer,
  prompts_created integer,
  prompts_expired_to_maybe integer,
  prompts_expired_kept integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  event_candidate record;
  prompt_due_candidate record;
  prompt_expired_candidate record;
  event_row public.events;
  sync_result record;
  total_offers_created integer := 0;
  total_offers_expired integer := 0;
  total_prompts_created integer := 0;
  total_prompts_expired_to_maybe integer := 0;
  total_prompts_expired_kept integer := 0;
  has_waitlist_now boolean;
begin
  -- 1) Offers: every event with a waitlist row or a pending offer might
  -- need an expiry or a top-up.
  for event_candidate in
    select distinct event_id from (
      select event_id from public.rsvps where status = 'waitlist'
      union
      select event_id from public.waitlist_offers where status = 'pending'
    ) due
  loop
    select * into sync_result from public.sync_event_waitlist(event_candidate.event_id, p_now);
    total_offers_created := total_offers_created + coalesce(sync_result.offers_created, 0);
    total_offers_expired := total_offers_expired + coalesce(sync_result.offers_expired, 0);
  end loop;

  -- 2) New "¿seguís yendo?" prompts: going RSVPs on a published plan
  -- starting inside the next 24h, with a nonempty waitlist right now, that
  -- have never been asked before (the unique (rsvp_id) constraint makes
  -- this safe to re-run - a second insert attempt for the same rsvp simply
  -- never matches the "not exists" below again).
  for prompt_due_candidate in
    select e.id as event_id, r.id as rsvp_id, r.user_id, e.title
    from public.events e
    join public.rsvps r on r.event_id = e.id and r.status = 'going'
    where e.status = 'published'
      and e.start_at > p_now
      and e.start_at <= p_now + interval '24 hours'
      and exists (select 1 from public.rsvps wl where wl.event_id = e.id and wl.status = 'waitlist')
      and not exists (select 1 from public.going_confirmation_prompts gp where gp.rsvp_id = r.id)
  loop
    insert into public.going_confirmation_prompts (event_id, rsvp_id, user_id, status, sent_at, expires_at)
    values (prompt_due_candidate.event_id, prompt_due_candidate.rsvp_id, prompt_due_candidate.user_id, 'pending', p_now, p_now + interval '4 hours')
    on conflict (rsvp_id) do nothing;

    if found then
      insert into public.notifications (user_id, type, payload, dedupe_key)
      values (
        prompt_due_candidate.user_id, 'going_confirmation_prompt',
        jsonb_build_object('event_id', prompt_due_candidate.event_id, 'title', prompt_due_candidate.title),
        'going_confirmation_prompt:' || prompt_due_candidate.rsvp_id
      )
      on conflict (dedupe_key) do nothing;
      total_prompts_created := total_prompts_created + 1;
    end if;
  end loop;

  -- 3) Expire prompts nobody answered within 4h. Demotes "going" to
  -- "maybe" only if the plan still has a waitlist at this exact moment
  -- (spec 3.9) - otherwise there is no seat pressure and nothing changes.
  for prompt_expired_candidate in
    select p.id, p.event_id, p.rsvp_id, p.user_id, e.title
    from public.going_confirmation_prompts p
    join public.events e on e.id = p.event_id
    where p.status = 'pending' and p.expires_at <= p_now
  loop
    select * into event_row from public.events where id = prompt_expired_candidate.event_id for update;

    select exists (
      select 1 from public.rsvps where event_id = prompt_expired_candidate.event_id and status = 'waitlist'
    ) into has_waitlist_now;

    if has_waitlist_now then
      update public.going_confirmation_prompts set status = 'expired_to_maybe', resolved_at = p_now
        where id = prompt_expired_candidate.id;
      update public.rsvps set status = 'maybe', updated_at = p_now
        where id = prompt_expired_candidate.rsvp_id and status = 'going';

      insert into public.notifications (user_id, type, payload, dedupe_key)
      values (
        prompt_expired_candidate.user_id, 'going_confirmation_expired',
        jsonb_build_object('event_id', prompt_expired_candidate.event_id, 'title', prompt_expired_candidate.title),
        'going_confirmation_expired:' || prompt_expired_candidate.rsvp_id
      )
      on conflict (dedupe_key) do nothing;

      select * into sync_result from public.sync_event_waitlist(prompt_expired_candidate.event_id, p_now);
      total_offers_created := total_offers_created + coalesce(sync_result.offers_created, 0);
      total_offers_expired := total_offers_expired + coalesce(sync_result.offers_expired, 0);
      total_prompts_expired_to_maybe := total_prompts_expired_to_maybe + 1;
    else
      update public.going_confirmation_prompts set status = 'expired_kept', resolved_at = p_now
        where id = prompt_expired_candidate.id;
      total_prompts_expired_kept := total_prompts_expired_kept + 1;
    end if;
  end loop;

  offers_created := total_offers_created;
  offers_expired := total_offers_expired;
  prompts_created := total_prompts_created;
  prompts_expired_to_maybe := total_prompts_expired_to_maybe;
  prompts_expired_kept := total_prompts_expired_kept;
  return next;
end;
$$;

revoke execute on function public.run_waitlist_cron(timestamptz) from public, anon, authenticated;
grant execute on function public.run_waitlist_cron(timestamptz) to service_role;
