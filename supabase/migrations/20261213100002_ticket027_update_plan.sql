-- Ticket 027: update_plan() (ticket 013) now bumps events.ics_sequence on a
-- real change and writes its notices with a dedupe_key, like ticket 010's
-- change notices did. Same signature, so create or replace. An edit that
-- changes nothing neither bumps the sequence nor notifies.
create or replace function public.update_plan(
  p_event_id uuid,
  p_title text,
  p_description text,
  p_type public.event_type,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_location_type public.location_type,
  p_max_people integer,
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
  event_row public.events;
  host_role public.member_role;
  going_count integer;
  outcome text;
  new_status public.event_status;
  before_row public.events;
  before_online_url text;
  changed boolean;
begin
  if caller is null then
    raise exception 'update_plan requires an authenticated caller';
  end if;

  if p_title is null or btrim(p_title) = '' then
    raise exception 'a title is required';
  end if;

  if p_max_people is null or p_max_people < 1 or p_max_people > 9999 then
    raise exception 'max_people must be between 1 and 9999';
  end if;

  if p_location_type in ('online', 'hybrid') and (p_online_url is null or p_online_url !~ '^https?://') then
    raise exception 'a valid http(s) online_url is required for online or hybrid events';
  end if;

  select * into event_row from public.events where id = p_event_id for update;
  if event_row.id is null then
    raise exception 'event not found';
  end if;

  before_row := event_row;
  select online_url into before_online_url from public.event_online_links where event_id = p_event_id;

  if event_row.status not in ('pending_approval', 'published') then
    raise exception 'this event can no longer be edited';
  end if;

  if not public.manages_event(p_event_id, caller) then
    raise exception 'only the host, a co-host, or an organizer/admin can edit this event';
  end if;

  select count(*) into going_count from public.rsvps where event_id = p_event_id and status = 'going';
  if p_max_people < going_count then
    raise exception 'max_people cannot be lower than the number of members already going (%)', going_count;
  end if;

  if p_type is distinct from event_row.type then
    select role into host_role
      from public.memberships
      where community_id = event_row.community_id and user_id = event_row.host_id;

    outcome := public.event_permission_outcome(host_role, p_type);
    if host_role is null or outcome not in ('publish', 'pending') then
      raise exception 'the host cannot propose this event type';
    end if;

    if outcome = 'pending' then
      new_status := 'pending_approval';
      update public.approvals
        set status = 'pending', decided_by = null, decided_at = null, reason = null, updated_at = now()
        where event_id = p_event_id;
    else
      new_status := 'published';
      update public.approvals
        set status = 'not_required', decided_by = null, decided_at = null, reason = null, updated_at = now()
        where event_id = p_event_id;
    end if;
  else
    new_status := event_row.status;
  end if;

  -- A real change bumps ics_sequence (calendar apps apply the update) and
  -- notifies; resubmitting the same values changes nothing and sends nothing.
  changed := btrim(p_title) is distinct from before_row.title
    or p_description is distinct from before_row.description
    or p_type is distinct from before_row.type
    or p_start_at is distinct from before_row.start_at
    or p_end_at is distinct from before_row.end_at
    or p_location_type is distinct from before_row.location_type
    or (case when p_location_type = 'online' then null else p_address end) is distinct from before_row.address
    or p_max_people is distinct from before_row.max_people
    or (case when p_location_type in ('online', 'hybrid') then p_online_url else null end) is distinct from before_online_url;

  update public.events
    set title = btrim(p_title),
        description = p_description,
        type = p_type,
        start_at = p_start_at,
        end_at = p_end_at,
        location_type = p_location_type,
        address = case when p_location_type = 'online' then null else p_address end,
        max_people = p_max_people,
        status = new_status,
        ics_sequence = case when changed then ics_sequence + 1 else ics_sequence end,
        updated_at = now()
    where id = p_event_id
    returning * into event_row;

  if p_location_type in ('online', 'hybrid') then
    insert into public.event_online_links (event_id, online_url)
      values (p_event_id, p_online_url)
      on conflict (event_id) do update set online_url = excluded.online_url, updated_at = now();
  else
    delete from public.event_online_links where event_id = p_event_id;
  end if;

  -- Notify every going/maybe/waitlist RSVP and every member whose scout invite
  -- is already visible to them - never a still-pending one, who hasn't been
  -- shown this event at all yet. In-app rows only. dedupe_key carries the new
  -- ics_sequence, so each real change notifies once.
  if changed then
    insert into public.notifications (user_id, type, payload, dedupe_key)
    select distinct user_id, 'event_changed',
           jsonb_build_object('event_id', p_event_id, 'title', event_row.title),
           'event_changed:' || user_id || ':' || event_row.ics_sequence
    from (
      select user_id from public.rsvps where event_id = p_event_id and status in ('going', 'maybe', 'waitlist')
      union
      select user_id from public.event_invites where event_id = p_event_id and status = 'visible'
    ) notify_targets
    on conflict (dedupe_key) do nothing;
  end if;

  return event_row;
end;
$$;

grant execute on function public.update_plan(
  uuid, text, text, public.event_type, timestamptz, timestamptz, public.location_type, integer, text, text
) to authenticated;
