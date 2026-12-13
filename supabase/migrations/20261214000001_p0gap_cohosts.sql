-- P0 gap: co-hosts (spec 3.6 and the action matrix, "add co-hosts to own
-- event"). event_cohosts, its read policy and manages_event() already
-- treat co-hosts as managers (tickets 002, 013, 023, 025); this adds the
-- only missing piece, a way to add and remove them.
--
-- Rules: whoever manages the plan (host, a co-host, an organizer or admin,
-- per manages_event()) can add or remove co-hosts. A co-host can always
-- step down. Up to 5 co-hosts per plan. The new co-host must be an active
-- member of the plan's community, can't be the host, and can't have a
-- block with the host. Cancelled or past plans can't change.
--
-- All three functions are security definer: event_cohosts has no insert or
-- delete policy, and the candidate search has to skip blocked people and
-- read names across the whole community. Granted to authenticated only.

create function public.add_event_cohost(p_event_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  ev public.events;
  cohost_count int;
begin
  if caller is null then
    raise exception 'add_event_cohost requires an authenticated caller';
  end if;

  select * into ev from public.events where id = p_event_id;
  if not found or not public.manages_event(p_event_id, caller) then
    raise exception 'no podés sumar coanfitriones a este plan';
  end if;

  if ev.status not in ('pending_approval', 'published') or ev.start_at <= now() then
    raise exception 'este plan ya no se puede cambiar';
  end if;

  if p_user_id is null or p_user_id = ev.host_id then
    raise exception 'esa persona ya organiza el plan';
  end if;

  if not public.is_member_of(ev.community_id, p_user_id)
     or exists (select 1 from public.community_removals cr where cr.community_id = ev.community_id and cr.user_id = p_user_id) then
    raise exception 'esa persona no es parte de la comunidad';
  end if;

  if public.has_block_between(ev.host_id, p_user_id) or public.has_block_between(caller, p_user_id) then
    raise exception 'no podés sumar a esa persona';
  end if;

  if exists (select 1 from public.event_cohosts where event_id = p_event_id and user_id = p_user_id) then
    return;
  end if;

  select count(*) into cohost_count from public.event_cohosts where event_id = p_event_id;
  if cohost_count >= 5 then
    raise exception 'un plan puede tener hasta 5 coanfitriones';
  end if;

  insert into public.event_cohosts (event_id, user_id) values (p_event_id, p_user_id);
end;
$$;

create function public.remove_event_cohost(p_event_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'remove_event_cohost requires an authenticated caller';
  end if;

  if p_user_id is distinct from caller and not public.manages_event(p_event_id, caller) then
    raise exception 'no podés sacar coanfitriones de este plan';
  end if;

  delete from public.event_cohosts where event_id = p_event_id and user_id = p_user_id;
end;
$$;

-- Up to 8 members of the plan's community whose display name matches the
-- query, minus the host, current co-hosts and anyone with a block with the
-- caller or the host. Only for someone who manages the plan.
create function public.search_cohost_candidates(p_event_id uuid, p_query text)
returns table (user_id uuid, display_name text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  ev public.events;
  q text := btrim(coalesce(p_query, ''));
begin
  if caller is null then
    raise exception 'search_cohost_candidates requires an authenticated caller';
  end if;

  select * into ev from public.events where id = p_event_id;
  if not found or not public.manages_event(p_event_id, caller) then
    raise exception 'no podés sumar coanfitriones a este plan';
  end if;

  if length(q) < 2 then
    return;
  end if;

  return query
    select p.user_id, p.display_name
    from public.memberships m
    join public.profiles p on p.user_id = m.user_id
    where m.community_id = ev.community_id
      and (m.suspended_until is null or m.suspended_until <= now())
      and m.user_id <> ev.host_id
      and m.user_id <> caller
      and p.display_name ilike '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
      and not exists (select 1 from public.event_cohosts ec where ec.event_id = ev.id and ec.user_id = m.user_id)
      and not exists (select 1 from public.community_removals cr where cr.community_id = ev.community_id and cr.user_id = m.user_id)
      and not public.has_block_between(caller, m.user_id)
      and not public.has_block_between(ev.host_id, m.user_id)
    order by p.display_name
    limit 8;
end;
$$;

revoke all on function public.add_event_cohost(uuid, uuid) from public, anon;
revoke all on function public.remove_event_cohost(uuid, uuid) from public, anon;
revoke all on function public.search_cohost_candidates(uuid, text) from public, anon;
grant execute on function public.add_event_cohost(uuid, uuid) to authenticated;
grant execute on function public.remove_event_cohost(uuid, uuid) to authenticated;
grant execute on function public.search_cohost_candidates(uuid, text) to authenticated;
