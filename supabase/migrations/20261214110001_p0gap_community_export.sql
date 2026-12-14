-- P0 gap (spec 3.5 action matrix, "export data: Admin: Full community
-- export"; 3.17 "cohorts by wave and circle; exports as CSV" - P0a/P0b has
-- no waves/circles for every community yet, so this is the community-wide
-- members/attendance/feedback export the action matrix asks for).
--
-- Admin-only (organizers excluded - lib/policy's canExportCommunity(),
-- same rule as canEditSettings()). Three read-only functions, same shape
-- as every other panel RPC (ticket 023): security definer, re-check
-- is_community_admin() inside, revoke from public/anon, grant to
-- authenticated. app/c/[slug]/panel/ajustes/export/[kind]/route.ts is a
-- second, independent check in front of these (never trust the UI; never
-- trust a single layer).
--
-- Emails live in auth.users, never exposed over PostgREST directly (see
-- get_pending_notification_emails()'s own comment) - these functions read
-- it because they run as the table owner (security definer), not because
-- authenticated has any grant on auth.users itself. Only an admin of the
-- named community can ever reach this: a member calling it for a
-- community they do not admin gets the exception before any row is read.
--
-- Feedback stays anonymous to the host here too (ticket 009's
-- get_feedback_aggregate() comment: "feedback is anonymous to the host,
-- not a public rating"). This function deliberately never selects or
-- joins the feedback author's identity - not even for an admin - so the
-- CSV route has nothing to leak; it fills the "author" column with a
-- fixed "anónimo" label itself.

create function public.get_community_export_members(p_community_id uuid)
returns table (
  user_id uuid,
  display_name text,
  email text,
  role text,
  status text,
  joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_community_admin(p_community_id, auth.uid()) then
    raise exception 'la exportación de la comunidad es solo para admins';
  end if;

  return query
    select combined.user_id, combined.display_name, combined.email, combined.role, combined.status, combined.joined_at
    from (
      select m.user_id, p.display_name, u.email::text, m.role::text,
             case when m.suspended_until is not null and m.suspended_until > now() then 'suspendido' else 'activo' end as status,
             m.created_at as joined_at
      from public.memberships m
      join auth.users u on u.id = m.user_id
      left join public.profiles p on p.user_id = m.user_id
      where m.community_id = p_community_id
      union all
      -- A removed member's membership row is gone (remove_member() deletes
      -- it), so there is no role or join date left to report - only that
      -- they were removed.
      select cr.user_id, p.display_name, u.email::text, null::text, 'removido'::text, null::timestamptz
      from public.community_removals cr
      join auth.users u on u.id = cr.user_id
      left join public.profiles p on p.user_id = cr.user_id
      where cr.community_id = p_community_id
    ) combined
    order by combined.status, combined.display_name nulls last;
end;
$$;

revoke execute on function public.get_community_export_members(uuid) from public, anon;
grant execute on function public.get_community_export_members(uuid) to authenticated;

create function public.get_community_export_attendance(p_community_id uuid)
returns table (
  event_title text,
  start_at timestamptz,
  display_name text,
  rsvp_status text,
  checked_in boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_community_admin(p_community_id, auth.uid()) then
    raise exception 'la exportación de la comunidad es solo para admins';
  end if;

  return query
    select e.title, e.start_at, coalesce(p.display_name, ''), r.status::text, (r.checked_in_at is not null)
    from public.rsvps r
    join public.events e on e.id = r.event_id
    left join public.profiles p on p.user_id = r.user_id
    where e.community_id = p_community_id
    order by e.start_at, p.display_name nulls last;
end;
$$;

revoke execute on function public.get_community_export_attendance(uuid) from public, anon;
grant execute on function public.get_community_export_attendance(uuid) to authenticated;

create function public.get_community_export_feedback(p_community_id uuid)
returns table (
  event_title text,
  start_at timestamptz,
  rating integer,
  comment text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_community_admin(p_community_id, auth.uid()) then
    raise exception 'la exportación de la comunidad es solo para admins';
  end if;

  return query
    select e.title, e.start_at, f.rating, f.comment
    from public.feedback f
    join public.events e on e.id = f.event_id
    where e.community_id = p_community_id
    order by e.start_at;
end;
$$;

revoke execute on function public.get_community_export_feedback(uuid) from public, anon;
grant execute on function public.get_community_export_feedback(uuid) to authenticated;
