-- Ticket 006: propose_event(), the only path for a member to create an
-- event row. Same shape as ticket 005's create_invite()/change_member_role():
-- security definer with every rule enforced inside, so there is no raw
-- INSERT policy on events/approvals/event_online_links/event_sources - a
-- direct table insert from a client is rejected by RLS by default, and
-- this function is the only way in.
--
-- Enforces, in order: authenticated caller, membership in the community,
-- our own email_verified_at flag (ticket 003: unverified members cannot
-- propose - lib/policy's canRsvp/getEffectiveEventPermission mirror this
-- for the app layer), the permission outcome from event_permission_outcome
-- (publish or pending only - "suggest" and "none" cannot create a real
-- event row in this ticket; suggest-as-idea is ticket 012), the safety
-- checklist acknowledgement for home/trip, max_people's range (also a
-- table check constraint, checked again here for a clearer error message)
-- and a valid online_url for online/hybrid.
--
-- "Repeat weekly" creates p_repeat_count (default 8) separate event rows,
-- one week apart, sharing a new repeat_group_id - each is independently
-- editable later (ticket 006 acceptance criteria), so each gets its own
-- approvals/event_online_links/event_sources rows too.
create function public.propose_event(
  p_community_id uuid,
  p_type public.event_type,
  p_title text,
  p_description text,
  p_location_type public.location_type,
  p_start_at timestamptz,
  p_max_people integer,
  p_audience public.event_audience default 'everyone',
  p_end_at timestamptz default null,
  p_cover_url text default null,
  p_address text default null,
  p_zone text default null,
  p_online_url text default null,
  p_tags text[] default '{}',
  p_repeat_weekly boolean default false,
  p_repeat_count integer default 8,
  p_checklist_acknowledged boolean default false,
  p_source_site text default null,
  p_source_url text default null,
  p_source_raw jsonb default null
)
returns setof public.events
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  caller_role public.member_role;
  outcome text;
  target_status public.event_status;
  approval_status public.approval_status;
  occurrence_start timestamptz;
  occurrence_end timestamptz;
  occurrence_count integer;
  group_id uuid;
  new_event public.events;
  i integer;
begin
  if caller is null then
    raise exception 'propose_event requires an authenticated caller';
  end if;

  if p_title is null or btrim(p_title) = '' then
    raise exception 'a title is required';
  end if;

  if p_max_people is null or p_max_people < 1 or p_max_people > 9999 then
    raise exception 'max_people must be between 1 and 9999';
  end if;

  select role into caller_role
    from public.memberships
    where community_id = p_community_id and user_id = caller;

  if caller_role is null then
    raise exception 'only a member of the community can propose an event for it';
  end if;

  if not exists (select 1 from public.users where id = caller and email_verified_at is not null) then
    raise exception 'only a verified member can propose an event';
  end if;

  outcome := public.event_permission_outcome(caller_role, p_type);
  if outcome not in ('publish', 'pending') then
    raise exception 'this role cannot propose this event type';
  end if;

  if public.requires_safety_checklist(caller_role, p_type) and not coalesce(p_checklist_acknowledged, false) then
    raise exception 'the safety checklist must be acknowledged for this event type';
  end if;

  if p_location_type in ('online', 'hybrid') and (p_online_url is null or p_online_url !~ '^https?://') then
    raise exception 'a valid http(s) online_url is required for online or hybrid events';
  end if;

  target_status := case outcome when 'publish' then 'published'::public.event_status else 'pending_approval'::public.event_status end;
  approval_status := case outcome when 'pending' then 'pending'::public.approval_status else 'not_required'::public.approval_status end;

  occurrence_count := case when p_repeat_weekly then greatest(coalesce(p_repeat_count, 8), 1) else 1 end;
  if occurrence_count > 1 then
    group_id := gen_random_uuid();
  end if;

  for i in 0 .. occurrence_count - 1 loop
    occurrence_start := p_start_at + (i * interval '7 days');
    occurrence_end := case when p_end_at is null then null else p_end_at + (i * interval '7 days') end;

    insert into public.events (
      community_id, host_id, type, title, description, cover_url,
      location_type, address, zone, start_at, end_at, max_people, audience,
      tags, status, repeat_weekly, repeat_group_id, source_url
    ) values (
      p_community_id, caller, p_type, btrim(p_title), p_description, p_cover_url,
      p_location_type, p_address, p_zone, occurrence_start, occurrence_end, p_max_people, p_audience,
      coalesce(p_tags, '{}'), target_status, coalesce(p_repeat_weekly, false), group_id, p_source_url
    )
    returning * into new_event;

    insert into public.approvals (event_id, status) values (new_event.id, approval_status);

    if p_location_type in ('online', 'hybrid') then
      insert into public.event_online_links (event_id, online_url) values (new_event.id, p_online_url);
    end if;

    if p_source_url is not null then
      insert into public.event_sources (event_id, source_site, raw_data)
        values (new_event.id, coalesce(p_source_site, 'other'), coalesce(p_source_raw, '{}'::jsonb));
    end if;

    return next new_event;
  end loop;

  return;
end;
$$;

grant execute on function public.propose_event(
  uuid, public.event_type, text, text, public.location_type, timestamptz, integer,
  public.event_audience, timestamptz, text, text, text, text, text[], boolean, integer,
  boolean, text, text, jsonb
) to authenticated;
