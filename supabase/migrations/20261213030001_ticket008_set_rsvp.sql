-- Ticket 008: set_rsvp(), the only path for a member to RSVP, change or
-- cancel. Security definer, same shape as tickets 006/007's
-- propose_event()/decide_approval() - every rule enforced inside, no raw
-- INSERT/UPDATE policy on rsvps for members, idempotent (RSVPing the same
-- status twice is a harmless no-op).
--
-- Capacity and the waitlist: requesting "going" on a full event (max_people
-- going RSVPs already, not counting the caller's own existing row) is
-- silently redirected to "waitlist" instead of failing - the caller finds
-- out by reading the returned row's actual status, same as the clickable
-- demo's "anotarme en espera". Freeing a "going" spot (by moving to maybe,
-- not_going or cancelled) promotes the earliest-waitlisted member, in
-- order, to "going" - "waitlist" itself can never be requested directly by
-- a member, only assigned by this function.
create function public.set_rsvp(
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

  -- A "going" spot was just freed - promote the earliest waitlisted member, if any.
  if existing_row.status = 'going' and effective_status <> 'going' then
    select id into promoted_id
      from public.rsvps
      where event_id = p_event_id and status = 'waitlist'
      order by waitlist_position asc
      limit 1;

    if promoted_id is not null then
      update public.rsvps set status = 'going', waitlist_position = null, updated_at = now() where id = promoted_id;
    end if;
  end if;

  return result_row;
end;
$$;

grant execute on function public.set_rsvp(uuid, public.rsvp_status) to authenticated;
