-- Ticket 022: the no-show job, host marking, and the reliability read
-- path. Constants mirrored in lib/reliability/constants.ts - keep in sync:
--   reliability window = 60 days (spec 3.9: "decays back over 60 days")
--   host marking window = from check-in close (3h after the plan ends) to
--   24 hours after the plan ends (spec 3.9: "hosts mark no-shows within 24
--   hours").

create or replace function public.reliability_window()
returns interval
language sql
immutable
as $$ select interval '60 days'; $$;

-- When a host may mark or clear a no-show: the check-in window must have
-- closed (so nobody can still be checked in), and it ends 24 hours after
-- the plan's effective end. Same inclusive-range shape as checkin_window().
create or replace function public.no_show_mark_window(p_start_at timestamptz, p_end_at timestamptz)
returns tstzrange
language sql
immutable
as $$
  select tstzrange(
    upper(public.checkin_window(p_start_at, p_end_at)),
    coalesce(p_end_at, p_start_at + interval '3 hours') + interval '24 hours',
    '[]'
  );
$$;

-- One row per counted attendance outcome for one member, newest-window
-- only. 'pending' outcomes (the plan is not decided yet) are simply not
-- returned. INTERNAL: revoked from every API role below, because it takes
-- any user id.
--   no_show  - an active (not cleared) rsvp_no_shows row.
--   attended - checked in, or a host cleared a no-show ("sí vino"), or the
--              plan had no check-in at all and its 24h host marking period
--              passed with no mark (ticket 022: "where no check-in exists,
--              going RSVP without a host-marked no-show").
--   pending  - everything else: not over yet, or the plan has check-ins
--              and the job has not yet marked this person.
-- Only 'going' RSVPs on published (never cancelled) plans count.
create or replace function public.reliability_outcomes(p_user_id uuid, p_now timestamptz default now())
returns table (rsvp_id uuid, event_id uuid, ended_at timestamptz, outcome text)
language sql
stable
security definer
set search_path = public
as $$
  select o.rsvp_id, o.event_id, o.ended_at, o.outcome
  from (
    select
      r.id as rsvp_id,
      e.id as event_id,
      coalesce(e.end_at, e.start_at + interval '3 hours') as ended_at,
      case
        when ns.rsvp_id is not null and ns.cleared_at is null and ns.marked_at <= p_now then 'no_show'
        when r.checked_in_at is not null then 'attended'
        when ns.rsvp_id is not null and ns.cleared_at is not null then 'attended'
        when exists (
          select 1 from public.rsvps c where c.event_id = e.id and c.checked_in_at is not null
        ) then 'pending'
        when p_now > coalesce(e.end_at, e.start_at + interval '3 hours') + interval '24 hours' then 'attended'
        else 'pending'
      end as outcome
    from public.rsvps r
    join public.events e on e.id = r.event_id
    left join public.rsvp_no_shows ns on ns.rsvp_id = r.id
    where r.user_id = p_user_id
      and r.status = 'going'
      and e.status = 'published'
      and coalesce(e.end_at, e.start_at + interval '3 hours') >= p_now - public.reliability_window()
      and coalesce(e.end_at, e.start_at + interval '3 hours') <= p_now
  ) o
  where o.outcome <> 'pending';
$$;

revoke execute on function public.reliability_outcomes(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.reliability_outcomes(uuid, timestamptz) to service_role;

-- The member's own attendance outcomes inside the window, for the profile
-- card. auth.uid() only - there is no user id parameter, so there is no
-- way to ask about anyone else. lib/reliability/score.ts turns the rows
-- into the number the member sees.
create or replace function public.get_my_reliability_outcomes(p_now timestamptz default now())
returns table (event_id uuid, ended_at timestamptz, outcome text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'get_my_reliability_outcomes requires an authenticated caller';
  end if;

  return query
    select o.event_id, o.ended_at, o.outcome
    from public.reliability_outcomes(caller, p_now) o
    order by o.ended_at desc;
end;
$$;

revoke execute on function public.get_my_reliability_outcomes(timestamptz) from public, anon;
grant execute on function public.get_my_reliability_outcomes(timestamptz) to authenticated;

-- 0, 1 or 2+ recent no-shows, as 0..2 - the only reliability signal that
-- ever leaves the member's own view, and only into scout ranking (see
-- _scout_signal_row below). INTERNAL, same reason as reliability_outcomes.
create or replace function public.recent_no_show_tier(p_user_id uuid, p_now timestamptz default now())
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select least(count(*), 2)::int
  from public.reliability_outcomes(p_user_id, p_now) o
  where o.outcome = 'no_show';
$$;

revoke execute on function public.recent_no_show_tier(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.recent_no_show_tier(uuid, timestamptz) to service_role;

-- The scheduled job (pnpm job:reminders runs it next to enqueue_due_reminders,
-- scripts/job-reminders.ts). Idempotent: a second run, or one after a
-- host cleared a mark, inserts nothing, because rsvp_no_shows keeps its
-- row (cleared_at is a tombstone). Returns how many rows it inserted.
-- Only looks 90 days back (the 60-day reliability window plus slack) so it
-- stays cheap as history grows.
create or replace function public.mark_due_no_shows(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_count integer;
begin
  with due as (
    select r.id
    from public.rsvps r
    join public.events e on e.id = r.event_id
    where r.status = 'going'
      and r.checked_in_at is null
      and e.status = 'published'
      and e.start_at >= p_now - interval '90 days'
      and p_now > upper(public.checkin_window(e.start_at, e.end_at))
      and exists (
        select 1 from public.rsvps c where c.event_id = e.id and c.checked_in_at is not null
      )
  ), ins as (
    insert into public.rsvp_no_shows (rsvp_id, source)
    select due.id, 'auto' from due
    on conflict (rsvp_id) do nothing
    returning 1
  )
  select count(*)::int into inserted_count from ins;

  return inserted_count;
end;
$$;

revoke execute on function public.mark_due_no_shows(timestamptz) from public, anon, authenticated;
grant execute on function public.mark_due_no_shows(timestamptz) to service_role;

-- Host marking. Same permission set as check-in (manages_event: host,
-- co-host, organizer or admin of the plan's community). Never the host's
-- own RSVP, never someone who checked in, only inside the marking window.
create or replace function public.mark_no_show(p_rsvp_id uuid)
returns table (rsvp_id uuid, display_name text, no_show boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  event_row public.events;
  rsvp_row public.rsvps;
  window_range tstzrange;
begin
  if caller is null then
    raise exception 'mark_no_show requires an authenticated caller';
  end if;

  select * into rsvp_row from public.rsvps where id = p_rsvp_id;
  if rsvp_row.id is null then
    raise exception 'código inválido';
  end if;

  select * into event_row from public.events where id = rsvp_row.event_id;
  if event_row.id is null or not public.manages_event(event_row.id, caller) then
    raise exception 'no podés marcar ausencias en este plan';
  end if;

  if event_row.status <> 'published' then
    raise exception 'este plan no está disponible';
  end if;

  if rsvp_row.status <> 'going' then
    raise exception 'esta persona no está en la lista de "voy"';
  end if;

  if rsvp_row.user_id = caller then
    raise exception 'no podés marcarte a vos mismo';
  end if;

  if rsvp_row.checked_in_at is not null then
    raise exception 'esta persona ya hizo check-in';
  end if;

  window_range := public.no_show_mark_window(event_row.start_at, event_row.end_at);
  if now() < lower(window_range) then
    raise exception 'todavía no podés marcar ausencias: el check-in sigue abierto';
  end if;
  if now() > upper(window_range) then
    raise exception 'ya pasó el plazo para marcar ausencias';
  end if;

  insert into public.rsvp_no_shows (rsvp_id, source, marked_by)
    values (rsvp_row.id, 'host', caller)
    on conflict on constraint rsvp_no_shows_pkey do update
      set source = 'host', marked_by = caller, marked_at = now(), cleared_at = null, cleared_by = null
      where public.rsvp_no_shows.cleared_at is not null;

  return query
    select rsvp_row.id, coalesce(p.display_name, ''), true
    from public.profiles p
    where p.user_id = rsvp_row.user_id;
end;
$$;

revoke execute on function public.mark_no_show(uuid) from public, anon;
grant execute on function public.mark_no_show(uuid) to authenticated;

-- "Sí vino": the host clears a no-show (theirs or the job's). The row
-- stays as a tombstone and the person counts as attended. Allowed in the
-- same marking window, extended to 24 hours after an automatic mark was
-- written, so a job that ran late never leaves the host without a chance
-- to correct it.
create or replace function public.clear_no_show(p_rsvp_id uuid)
returns table (rsvp_id uuid, display_name text, no_show boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  event_row public.events;
  rsvp_row public.rsvps;
  mark_row public.rsvp_no_shows;
  window_range tstzrange;
begin
  if caller is null then
    raise exception 'clear_no_show requires an authenticated caller';
  end if;

  select * into rsvp_row from public.rsvps where id = p_rsvp_id;
  if rsvp_row.id is null then
    raise exception 'código inválido';
  end if;

  select * into event_row from public.events where id = rsvp_row.event_id;
  if event_row.id is null or not public.manages_event(event_row.id, caller) then
    raise exception 'no podés marcar ausencias en este plan';
  end if;

  select * into mark_row from public.rsvp_no_shows ns where ns.rsvp_id = rsvp_row.id and ns.cleared_at is null;
  if mark_row.rsvp_id is null then
    raise exception 'esta persona no está marcada como ausente';
  end if;

  window_range := public.no_show_mark_window(event_row.start_at, event_row.end_at);
  if now() > greatest(upper(window_range), mark_row.marked_at + interval '24 hours') then
    raise exception 'ya pasó el plazo para marcar ausencias';
  end if;

  update public.rsvp_no_shows
    set cleared_at = now(), cleared_by = caller
    where public.rsvp_no_shows.rsvp_id = rsvp_row.id;

  return query
    select rsvp_row.id, coalesce(p.display_name, ''), false
    from public.profiles p
    where p.user_id = rsvp_row.user_id;
end;
$$;

revoke execute on function public.clear_no_show(uuid) from public, anon;
grant execute on function public.clear_no_show(uuid) to authenticated;

-- Attendance is a record, not a draft: a host can undo a check-in (ticket
-- 020) only until 24 hours after the plan ends, the same cut-off as
-- marking. Without it, undoing a months-old check-in would silently
-- rewrite a member's reliability. Same function as ticket 020's, plus the
-- time bound.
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

  if now() > upper(public.no_show_mark_window(event_row.start_at, event_row.end_at)) then
    raise exception 'ya pasó el plazo para deshacer este check-in';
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

-- The host's guest list, now with each person's no-show state (the host
-- sees only the marks on this plan - never a member's score).
drop function if exists public.get_checkin_guest_list(uuid);
create function public.get_checkin_guest_list(p_event_id uuid)
returns table (
  rsvp_id uuid,
  user_id uuid,
  display_name text,
  checked_in_at timestamptz,
  check_in_method text,
  no_show boolean,
  no_show_source text
)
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
    select
      r.id,
      r.user_id,
      coalesce(p.display_name, ''),
      r.checked_in_at,
      r.check_in_method,
      (ns.rsvp_id is not null and ns.cleared_at is null),
      case when ns.rsvp_id is not null and ns.cleared_at is null then ns.source else null end
    from public.rsvps r
    join public.profiles p on p.user_id = r.user_id
    left join public.rsvp_no_shows ns on ns.rsvp_id = r.id
    where r.event_id = p_event_id
      and r.status = 'going'
      and not public.has_block_between(caller, r.user_id)
    order by p.display_name nulls last;
end;
$$;

revoke execute on function public.get_checkin_guest_list(uuid) from public, anon;
grant execute on function public.get_checkin_guest_list(uuid) to authenticated;
