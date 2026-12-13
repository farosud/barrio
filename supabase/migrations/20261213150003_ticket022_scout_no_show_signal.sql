-- Ticket 022: plug the no-show signal into scout (ticket 012).
--
-- _scout_signal_row()/get_scout_signals() gain recent_no_show_count: 0, 1
-- or 2 (two or more), the member's active no-shows inside the 60-day
-- reliability window. lib/scout/matching.ts uses it only to rank a
-- candidate lower - it never appears in a reason line or on screen.
--
-- Decision (flag for Emi): this is the one place a reliability-derived
-- number reaches a host's session (the scout preview runs as the host).
-- It is a coarse 0/1/2 tier, not the score, and it is only ever read to
-- sort. Hosts never see a member's score, percentage or counts.
--
-- _scout_signal_row takes any user id, so it is now revoked from every API
-- role (ticket 012 left it at the default execute grant); it is only
-- called from security definer functions (get_scout_signals,
-- create_scout_invites), which run as the owner.
drop function if exists public.get_scout_signals(uuid, public.event_type, timestamptz);
drop function if exists public._scout_signal_row(uuid, uuid, public.event_type, timestamptz);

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
  scout_enabled boolean,
  recent_no_show_count integer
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
    pp.scout_suggestions_enabled,
    public.recent_no_show_tier(p_user_id, now())
  from public.profiles p
  join public.profile_private pp on pp.user_id = p.user_id
  where p.user_id = p_user_id;
$$;

revoke execute on function public._scout_signal_row(uuid, uuid, public.event_type, timestamptz) from public, anon, authenticated;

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
  scout_enabled boolean,
  recent_no_show_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  select m.user_id, s.first_name, s.interests, s.attended_type_count, s.availability_fit, s.recent_invite_count, s.scout_enabled, s.recent_no_show_count
  from public.memberships m
  cross join lateral public._scout_signal_row(m.user_id, p_community_id, p_event_type, p_start_at) s
  where m.community_id = p_community_id
    and m.user_id <> auth.uid()
    and public.is_member_of(p_community_id, auth.uid())
    and not public.has_block_between(auth.uid(), m.user_id);
$$;

revoke execute on function public.get_scout_signals(uuid, public.event_type, timestamptz) from public, anon;
grant execute on function public.get_scout_signals(uuid, public.event_type, timestamptz) to authenticated;
