-- Ticket 010: RSVP confirmation, event change/cancellation notices, and
-- closing the one real gap left in 002/008/009's block coverage
-- (get_event_attendees never excluded a blocked person).

-- create or replace, not an edit to 20261213030001_ticket008_set_rsvp.sql -
-- same body, plus one addition: a 'rsvp_confirmation' notification the
-- moment a "going" RSVP is newly created or transitions in from another
-- status. Guarded on the transition itself (existing_row.id is null or
-- existing_row.status <> 'going'), not just "status = going", so calling
-- set_rsvp('going') again while already going - the function's own
-- idempotence - sends nothing a second time.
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
  event_row public.events;
  existing_row public.rsvps;
  effective_status public.rsvp_status;
  going_count integer;
  next_waitlist_position integer;
  result_row public.rsvps;
  promoted_id uuid;
  was_newly_going boolean := false;
begin
  if caller is null then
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
    where community_id = event_row.community_id and user_id = caller
  ) then
    raise exception 'only a member of the community can RSVP to this event';
  end if;

  if not exists (select 1 from public.users where id = caller and email_verified_at is not null) then
    raise exception 'only a verified member can RSVP';
  end if;

  select * into existing_row from public.rsvps where event_id = p_event_id and user_id = caller for update;

  effective_status := p_status;

  if p_status = 'going' then
    select count(*) into going_count
      from public.rsvps
      where event_id = p_event_id and status = 'going' and user_id <> caller;
    if going_count >= event_row.max_people then
      effective_status := 'waitlist';
    end if;
  end if;

  if effective_status = 'waitlist' then
    select coalesce(max(waitlist_position), 0) + 1 into next_waitlist_position
      from public.rsvps where event_id = p_event_id and status = 'waitlist';
  else
    next_waitlist_position := null;
  end if;

  was_newly_going := effective_status = 'going' and (existing_row.id is null or existing_row.status <> 'going');

  if existing_row.id is null then
    insert into public.rsvps (event_id, user_id, status, waitlist_position)
      values (p_event_id, caller, effective_status, next_waitlist_position)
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
      caller, 'rsvp_confirmation',
      jsonb_build_object('event_id', p_event_id, 'rsvp_id', result_row.id),
      'rsvp_confirmation:' || result_row.id
    )
    on conflict (dedupe_key) do nothing;
  end if;

  -- A "going" spot was just freed - promote the earliest waitlisted member, if any.
  if existing_row.status = 'going' and effective_status <> 'going' then
    select id into promoted_id
      from public.rsvps
      where event_id = p_event_id and status = 'waitlist'
      order by waitlist_position asc
      limit 1;

    if promoted_id is not null then
      update public.rsvps set status = 'going', waitlist_position = null, updated_at = now() where id = promoted_id;
      insert into public.notifications (user_id, type, payload, dedupe_key)
      values (
        (select user_id from public.rsvps where id = promoted_id), 'rsvp_confirmation',
        jsonb_build_object('event_id', p_event_id, 'rsvp_id', promoted_id),
        'rsvp_confirmation:' || promoted_id
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end if;

  return result_row;
end;
$$;

grant execute on function public.set_rsvp(uuid, public.rsvp_status) to authenticated;

-- cancel_event()/reschedule_event(): ticket 006 explicitly left "no
-- edit/cancel UI" out of scope since nothing needed it yet - ticket 010's
-- "event time or place changes notify going RSVPs" is exactly what does.
-- Same shape as every other write path (security definer, manages_event()-
-- gated, no raw UPDATE policy on events for members).
create function public.cancel_event(p_event_id uuid)
returns public.events
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  result_row public.events;
begin
  if caller is null or not public.manages_event(p_event_id, caller) then
    raise exception 'only the host or organizers can cancel this plan';
  end if;

  update public.events
    set status = 'cancelled', ics_sequence = ics_sequence + 1, updated_at = now()
    where id = p_event_id and status <> 'cancelled'
    returning * into result_row;

  if result_row.id is null then
    raise exception 'this plan is already cancelled, or does not exist';
  end if;

  insert into public.notifications (user_id, type, payload, dedupe_key)
  select r.user_id, 'event_cancelled',
         jsonb_build_object('event_id', p_event_id),
         'event_cancelled:' || r.id || ':' || result_row.ics_sequence
  from public.rsvps r
  where r.event_id = p_event_id and r.status = 'going'
  on conflict (dedupe_key) do nothing;

  return result_row;
end;
$$;

grant execute on function public.cancel_event(uuid) to authenticated;

-- Only updates the fields actually passed (null = "leave as is"). Notifies
-- going RSVPs only when the time or the place (address or online link)
-- actually changed - editing the description, say, stays silent, and
-- calling this again with the exact same values is a no-op (no bumped
-- sequence, no notification), which is what makes it safe to resubmit a
-- form twice.
create function public.reschedule_event(
  p_event_id uuid,
  p_start_at timestamptz default null,
  p_end_at timestamptz default null,
  p_address text default null,
  p_online_url text default null
)
returns public.events
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  before_row public.events;
  after_row public.events;
  before_online_url text;
  changed boolean := false;
begin
  if caller is null or not public.manages_event(p_event_id, caller) then
    raise exception 'only the host or organizers can reschedule this plan';
  end if;

  select * into before_row from public.events where id = p_event_id for update;
  if before_row.id is null then
    raise exception 'event not found';
  end if;

  select online_url into before_online_url from public.event_online_links where event_id = p_event_id;

  changed :=
    (p_start_at is not null and p_start_at <> before_row.start_at)
    or (p_address is not null and before_row.location_type <> 'online' and p_address <> coalesce(before_row.address, ''))
    or (p_online_url is not null and p_online_url <> coalesce(before_online_url, ''));

  update public.events
    set start_at = coalesce(p_start_at, start_at),
        end_at = coalesce(p_end_at, end_at),
        address = case when p_address is not null then p_address else address end,
        ics_sequence = case when changed then ics_sequence + 1 else ics_sequence end,
        updated_at = now()
    where id = p_event_id
    returning * into after_row;

  if p_online_url is not null then
    insert into public.event_online_links (event_id, online_url)
      values (p_event_id, p_online_url)
      on conflict (event_id) do update set online_url = excluded.online_url, updated_at = now();
  end if;

  if changed then
    insert into public.notifications (user_id, type, payload, dedupe_key)
    select r.user_id, 'event_changed',
           jsonb_build_object('event_id', p_event_id, 'start_at', after_row.start_at),
           'event_changed:' || r.id || ':' || after_row.ics_sequence
    from public.rsvps r
    where r.event_id = p_event_id and r.status = 'going'
    on conflict (dedupe_key) do nothing;
  end if;

  return after_row;
end;
$$;

grant execute on function public.reschedule_event(uuid, timestamptz, timestamptz, text, text) to authenticated;

-- create or replace, not an edit to 20261213050002_ticket009_feedback_reads.sql -
-- same shape and grant, with one added filter: a blocked person (either
-- direction) never appears as a "see again" candidate. 008/009 never
-- needed this because nothing listed attendees by identity before
-- get_event_attendees; this is that gap, closed in a new migration per
-- Emi's instructions rather than editing the 009 one.
create or replace function public.get_event_attendees(p_event_id uuid)
returns table (user_id uuid, first_name text)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id, split_part(coalesce(p.display_name, ''), ' ', 1)
  from public.rsvps r
  join public.profiles p on p.user_id = r.user_id
  where r.event_id = p_event_id
    and r.status = 'going'
    and r.user_id <> auth.uid()
    and not public.has_block_between(auth.uid(), r.user_id)
    and exists (
      select 1 from public.rsvps caller_r
      where caller_r.event_id = p_event_id and caller_r.user_id = auth.uid() and caller_r.status = 'going'
    );
$$;

grant execute on function public.get_event_attendees(uuid) to authenticated;
