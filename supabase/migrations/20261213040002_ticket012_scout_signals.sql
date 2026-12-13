-- Ticket 012: scout matching signals. These functions only ever return
-- aggregates and booleans, never a private field - profile_private's exact
-- zones, raw availability map, agent summary and social handles never
-- leave this file. get_scout_signals() is the only thing the propose
-- screen calls to build a scout preview; lib/scout/matching.ts (TypeScript,
-- unit tested without Docker) turns these rows into a ranked, honest
-- reason line per candidate - see that file for why the ranking itself
-- lives there and not here.

-- Mirrors lib/feed/ranking.ts's slotForStartAt() bucket (ticket 008), in
-- SQL, for the one piece of availability matching that has to run inside a
-- security definer function (profile_private.availability is never
-- selectable directly by anyone but its owner).
create function public.availability_slot_for(p_start_at timestamptz, p_time_zone text)
returns text
language sql
stable
as $$
  select case
    when extract(isodow from (p_start_at at time zone p_time_zone)) = 7 then
      case when extract(hour from (p_start_at at time zone p_time_zone)) < 13
        then 'domingos a la mañana' else 'domingos a la tarde' end
    when extract(isodow from (p_start_at at time zone p_time_zone)) = 6 then
      case when extract(hour from (p_start_at at time zone p_time_zone)) < 18
        then 'sábados de día' else 'sábados a la noche' end
    when extract(hour from (p_start_at at time zone p_time_zone)) >= 11
      and extract(hour from (p_start_at at time zone p_time_zone)) < 16
      then 'mediodías'
    else 'noches entre semana'
  end;
$$;

-- Mirrors lib/feed/ranking.ts's EVENT_TYPE_RELATED_INTERESTS (ticket 008) -
-- a stand-in for real event tags until the propose form asks for them.
create function public.event_type_related_interests(t public.event_type)
returns text[]
language sql
immutable
as $$
  select case t
    when 'casual_meetup' then array['cenas con gente nueva', 'música en vivo']
    when 'dinner' then array['cenas con gente nueva']
    when 'workshop' then array['construir cosas', 'finanzas']
    when 'home' then array['cenas con gente nueva']
    when 'trip' then array['caminar', 'fotografía']
    when 'paid' then array[]::text[]
    when 'group_call' then array['emprender']
    when 'podcast_live' then array['emprender', 'libros']
    else array[]::text[]
  end;
$$;

-- Mirrors lib/events/labels.ts's EVENT_TYPE_LABELS exactly (same singular
-- es-AR text), for a reason line like "fue a 2 planes de cena en faro".
create function public.event_type_label(t public.event_type)
returns text
language sql
immutable
as $$
  select case t
    when 'casual_meetup' then 'juntada'
    when 'dinner' then 'cena'
    when 'workshop' then 'taller'
    when 'home' then 'en una casa'
    when 'trip' then 'viaje o retiro'
    when 'paid' then 'con pago'
    when 'group_call' then 'llamada grupal'
    when 'podcast_live' then 'podcast / en vivo'
    else 'plan'
  end;
$$;

-- Server-side mirror of lib/scout/matching.ts's buildScoutReason() - used
-- only inside create_scout_invites() (20261213040003), as defense in depth
-- so a client can never make up its own reason text for a stored invite.
-- Returns null when there is nothing true and specific enough to say,
-- same priority order as the TypeScript version: a shared interest first,
-- then past attendance, then availability fit alone.
create function public.build_scout_reason(
  p_interests text[],
  p_attended_type_count integer,
  p_availability_fit boolean,
  p_event_type public.event_type
)
returns text
language plpgsql
immutable
as $$
declare
  related text[] := public.event_type_related_interests(p_event_type);
  matched text;
begin
  select i into matched from unnest(coalesce(p_interests, '{}')) i where i = any(related) limit 1;

  if matched is not null and p_attended_type_count > 0 then
    return 'le gusta ' || matched || ' · fue a ' || p_attended_type_count || ' planes de ' ||
      public.event_type_label(p_event_type) || ' en faro';
  elsif matched is not null then
    return 'le gusta ' || matched;
  elsif p_attended_type_count > 0 then
    return 'fue a ' || p_attended_type_count || ' planes de ' || public.event_type_label(p_event_type) || ' en faro';
  elsif p_availability_fit then
    return 'tiene disponibilidad para este horario';
  else
    return null;
  end if;
end;
$$;

-- One candidate's raw signals, computed with definer privileges so it can
-- read profile_private.availability/scout_suggestions_enabled without any
-- RLS policy ever exposing those columns directly. Shared by
-- get_scout_signals() (the preview) and create_scout_invites() (storing
-- the final list), so there is exactly one place this is computed.
create function public._scout_signal_row(
  p_user_id uuid,
  p_community_id uuid,
  p_event_type public.event_type,
  p_start_at timestamptz
)
returns table (
  first_name text,
  interests text[],
  attended_type_count integer,
  availability_fit boolean,
  recent_invite_count integer,
  scout_enabled boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    split_part(coalesce(p.display_name, ''), ' ', 1),
    coalesce(p.interests, '{}'),
    (
      select count(*)::int
      from public.rsvps r
      join public.events e on e.id = r.event_id
      where r.user_id = p_user_id
        and r.status = 'going'
        and e.type = p_event_type
        and e.community_id = p_community_id
    ),
    coalesce(
      (pp.availability ->> public.availability_slot_for(
        p_start_at,
        (select c.time_zone from public.communities c where c.id = p_community_id)
      ))::boolean,
      false
    ),
    (
      select count(*)::int
      from public.event_invites ei
      where ei.user_id = p_user_id and ei.created_at >= now() - interval '7 days'
    ),
    pp.scout_suggestions_enabled
  from public.profiles p
  join public.profile_private pp on pp.user_id = p.user_id
  where p.user_id = p_user_id;
$$;

-- The scout preview's data source: every other member of the community,
-- not blocked either way, with their raw (but never private) signals -
-- lib/scout/matching.ts's rankScoutSignals() does the actual filtering
-- (opted-out, over the weekly cap, no honest reason) and ranking. Returns
-- nothing for a caller who isn't a member of p_community_id, rather than
-- raising, since this is a read-only preview.
create function public.get_scout_signals(
  p_community_id uuid,
  p_event_type public.event_type,
  p_start_at timestamptz
)
returns table (
  user_id uuid,
  first_name text,
  interests text[],
  attended_type_count integer,
  availability_fit boolean,
  recent_invite_count integer,
  scout_enabled boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select m.user_id, s.first_name, s.interests, s.attended_type_count, s.availability_fit, s.recent_invite_count, s.scout_enabled
  from public.memberships m
  cross join lateral public._scout_signal_row(m.user_id, p_community_id, p_event_type, p_start_at) s
  where m.community_id = p_community_id
    and m.user_id <> auth.uid()
    and public.is_member_of(p_community_id, auth.uid())
    and not public.has_block_between(auth.uid(), m.user_id);
$$;

grant execute on function public.get_scout_signals(uuid, public.event_type, timestamptz) to authenticated;
