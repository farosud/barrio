-- Ticket 020: the three check-in write paths. All security definer, same
-- shape as every other P0b write path (propose_event()/decide_approval()/
-- cancel_plan_cascade()) - manages_event()-gated, the same set
-- lib/policy's canCheckIn() (an alias of canManageEvent()) mirrors.
--
-- Error messages are deliberately split into two groups:
--   - "you don't manage this event" / "this plan isn't open for
--     check-in" / the two window messages are clear and specific - none
--     of them help an attacker guess a token, since the caller already
--     has to manage the named event to get this far.
--   - a wrong event's token, a tampered token, an unknown token, and a
--     non-"going" RSVP's token all collapse into one generic "código
--     inválido" from check_in_by_token() - deliberately no oracle beyond
--     "invalid" about which of those it was.
-- Both functions are idempotent: checking in an already-checked-in RSVP
-- returns the existing checked_in_at (already_checked_in = true) and
-- never overwrites it or creates a second row - there is nothing to
-- overwrite, since attendance lives on the one rsvps row itself.

create or replace function public.check_in_by_token(p_event_id uuid, p_token text)
returns table (rsvp_id uuid, display_name text, already_checked_in boolean, checked_in_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  event_row public.events;
  rsvp_row public.rsvps;
  window_range tstzrange;
  was_already boolean;
begin
  if caller is null then
    raise exception 'check_in_by_token requires an authenticated caller';
  end if;

  select * into event_row from public.events where id = p_event_id;
  if event_row.id is null or not public.manages_event(p_event_id, caller) then
    raise exception 'no podés hacer check-in en este plan';
  end if;

  if event_row.status <> 'published' then
    raise exception 'este plan no está disponible para check-in';
  end if;

  window_range := public.checkin_window(event_row.start_at, event_row.end_at);
  if now() < lower(window_range) then
    raise exception 'el check-in abre 2 h antes del plan';
  end if;
  if now() > upper(window_range) then
    raise exception 'el check-in ya cerró';
  end if;

  select r.* into rsvp_row
  from public.rsvps r
  join public.rsvp_checkin_tokens t on t.rsvp_id = r.id
  where t.token = p_token
    and r.event_id = p_event_id
    and r.status = 'going';

  if rsvp_row.id is null then
    raise exception 'código inválido';
  end if;

  was_already := rsvp_row.checked_in_at is not null;
  if not was_already then
    update public.rsvps
      set checked_in_at = now(), checked_in_by = caller, check_in_method = 'qr'
      where id = rsvp_row.id
      returning * into rsvp_row;
  end if;

  return query
    select rsvp_row.id, coalesce(p.display_name, ''), was_already, rsvp_row.checked_in_at
    from public.profiles p
    where p.user_id = rsvp_row.user_id;
end;
$$;

revoke execute on function public.check_in_by_token(uuid, text) from public;
grant execute on function public.check_in_by_token(uuid, text) to authenticated;

-- Manual check-in by rsvp id, from the host's own guest list (so there is
-- no "wrong event" ambiguity to hide - the rsvp id came from a list the
-- host already fetched for this exact event).
create or replace function public.check_in_rsvp(p_rsvp_id uuid)
returns table (rsvp_id uuid, display_name text, already_checked_in boolean, checked_in_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  event_row public.events;
  rsvp_row public.rsvps;
  window_range tstzrange;
  was_already boolean;
begin
  if caller is null then
    raise exception 'check_in_rsvp requires an authenticated caller';
  end if;

  select * into rsvp_row from public.rsvps where id = p_rsvp_id;
  if rsvp_row.id is null then
    raise exception 'código inválido';
  end if;

  select * into event_row from public.events where id = rsvp_row.event_id;
  if event_row.id is null or not public.manages_event(event_row.id, caller) then
    raise exception 'no podés hacer check-in en este plan';
  end if;

  if event_row.status <> 'published' then
    raise exception 'este plan no está disponible para check-in';
  end if;

  if rsvp_row.status <> 'going' then
    raise exception 'esta persona no está en la lista de "voy"';
  end if;

  window_range := public.checkin_window(event_row.start_at, event_row.end_at);
  if now() < lower(window_range) then
    raise exception 'el check-in abre 2 h antes del plan';
  end if;
  if now() > upper(window_range) then
    raise exception 'el check-in ya cerró';
  end if;

  was_already := rsvp_row.checked_in_at is not null;
  if not was_already then
    update public.rsvps
      set checked_in_at = now(), checked_in_by = caller, check_in_method = 'manual'
      where id = rsvp_row.id
      returning * into rsvp_row;
  end if;

  return query
    select rsvp_row.id, coalesce(p.display_name, ''), was_already, rsvp_row.checked_in_at
    from public.profiles p
    where p.user_id = rsvp_row.user_id;
end;
$$;

revoke execute on function public.check_in_rsvp(uuid) from public;
grant execute on function public.check_in_rsvp(uuid) to authenticated;

-- Undoes a host's own mistaken check-in. Not window-gated - a host
-- fixing a mis-scan should be able to do so any time after the fact, not
-- just before the window closes.
create or replace function public.undo_check_in(p_rsvp_id uuid)
returns table (rsvp_id uuid, display_name text, already_checked_in boolean, checked_in_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  event_row public.events;
  rsvp_row public.rsvps;
begin
  if caller is null then
    raise exception 'undo_check_in requires an authenticated caller';
  end if;

  select * into rsvp_row from public.rsvps where id = p_rsvp_id;
  if rsvp_row.id is null then
    raise exception 'código inválido';
  end if;

  select * into event_row from public.events where id = rsvp_row.event_id;
  if event_row.id is null or not public.manages_event(event_row.id, caller) then
    raise exception 'no podés deshacer el check-in en este plan';
  end if;

  if rsvp_row.checked_in_at is null then
    raise exception 'esta persona no tiene check-in';
  end if;

  update public.rsvps
    set checked_in_at = null, checked_in_by = null, check_in_method = null
    where id = rsvp_row.id
    returning * into rsvp_row;

  return query
    select rsvp_row.id, coalesce(p.display_name, ''), false, rsvp_row.checked_in_at
    from public.profiles p
    where p.user_id = rsvp_row.user_id;
end;
$$;

revoke execute on function public.undo_check_in(uuid) from public;
grant execute on function public.undo_check_in(uuid) to authenticated;

-- The host's manual check-in list: every going RSVP for an event the
-- caller manages, with its check-in state - block-filtered the same way
-- get_event_attendees() is (20261213070004_ticket010_event_changes_and_rsvp.sql),
-- so a host never sees a blocked member's name here either.
create or replace function public.get_checkin_guest_list(p_event_id uuid)
returns table (rsvp_id uuid, user_id uuid, display_name text, checked_in_at timestamptz, check_in_method text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or not public.manages_event(p_event_id, caller) then
    raise exception 'no podés ver la lista de este plan';
  end if;

  return query
    select r.id, r.user_id, coalesce(p.display_name, ''), r.checked_in_at, r.check_in_method
    from public.rsvps r
    join public.profiles p on p.user_id = r.user_id
    where r.event_id = p_event_id
      and r.status = 'going'
      and not public.has_block_between(caller, r.user_id)
    order by p.display_name nulls last;
end;
$$;

revoke execute on function public.get_checkin_guest_list(uuid) from public;
grant execute on function public.get_checkin_guest_list(uuid) to authenticated;
