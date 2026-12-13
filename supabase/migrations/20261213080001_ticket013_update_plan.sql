-- Ticket 013: update_plan(), the only path to edit a proposed event.
-- Security definer, same shape as ticket 006/007/008's propose_event()/
-- decide_approval()/set_rsvp() - every rule enforced inside, no raw UPDATE
-- policy on events/event_online_links for members, so a direct table
-- write from a client is rejected by RLS by default.
--
-- Named update_plan(), not update_event() or reschedule_event(): ticket
-- 010 (reminders/ICS, a parallel branch) also touches event
-- change/cancel notices and set_rsvp() directly - this name is chosen to
-- avoid any collision once both branches merge, documented in
-- docs/STATUS.md. It does not redefine set_rsvp() or touch
-- events.ics_sequence/notifications.dedupe_key, both of which belong to
-- that other ticket.
--
-- Only the host, a co-host, or a community organizer/admin may call this
-- (manages_event(), the same rule lib/policy's canManageEvent() mirrors
-- for the app layer); only a pending_approval or published event can be
-- edited - a rejected or already-cancelled one is terminal (ticket 007
-- already treats rejected the same way; ticket 013 extends it to
-- cancelled). Editing one occurrence of a weekly repeat only ever touches
-- this row - "repeat weekly" (ticket 006) already stores each occurrence
-- as its own independent event row, so there is nothing else to scope to.
--
-- Lowering max_people below the number of members already going is
-- refused with a clear message (ticket 013 acceptance criterion).
-- Online/hybrid still require a valid http(s) link; switching away from
-- online/hybrid drops the event_online_links row entirely, so
-- online_url stays exactly as RSVP-gated as it was at creation (ticket 006).
--
-- Changing the event type re-evaluates the permission outcome - using
-- the event's own HOST's role (not necessarily the caller's, who may be
-- an organizer editing someone else's event), the same way propose_event()
-- decides what a brand-new proposal of that type would get. An edit that
-- would now need approval goes back to pending_approval (approvals row
-- reset to 'pending'); one that would now publish immediately is marked
-- published (approvals row reset to 'not_required') - a decision made for
-- this ticket since neither the ticket nor the brief specifies which way
-- to resolve a type change, documented in docs/STATUS.md. The safety
-- checklist is intentionally not re-checked on edit (out of scope here -
-- it only ever gates the original proposal).
create function public.update_plan(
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

  -- Notify every going/maybe/waitlist RSVP and every member whose scout
  -- invite is already visible to them - never a still-pending one, who
  -- hasn't been shown this event at all yet. Plain in-app rows only - no
  -- dedupe_key column exists on this branch (ticket 010 adds it).
  insert into public.notifications (user_id, type, payload)
  select distinct user_id, 'event_changed', jsonb_build_object('event_id', p_event_id, 'title', event_row.title)
  from (
    select user_id from public.rsvps where event_id = p_event_id and status in ('going', 'maybe', 'waitlist')
    union
    select user_id from public.event_invites where event_id = p_event_id and status = 'visible'
  ) notify_targets;

  return event_row;
end;
$$;

grant execute on function public.update_plan(
  uuid, text, text, public.event_type, timestamptz, timestamptz, public.location_type, integer, text, text
) to authenticated;
