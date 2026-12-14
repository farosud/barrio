-- Platform admin (spec 3.22): the staff-only SQL surface for /admin. Every
-- function here checks public.is_platform_staff(auth.uid()) itself - never
-- a client-supplied flag - and every write requires a non-blank reason and
-- logs to platform_staff_audit_log. Reads are staff-only too (raising the
-- same error a non-staff caller would get from hitting the table's RLS, so
-- there is one consistent message the UI can show for "you're not staff").

create function public.admin_require_staff()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_platform_staff(auth.uid()) then
    raise exception 'esto es solo para el equipo de barrio';
  end if;
end;
$$;

revoke execute on function public.admin_require_staff() from public, anon, authenticated;

-- Every community, for the health overview: name, member count, plans
-- scheduled this week (published, starting in the next 7 days) and open
-- reports, plus suspended_at so the UI can show active/suspended.
create function public.admin_list_communities()
returns table (
  community_id uuid,
  slug text,
  name text,
  member_count integer,
  plans_this_week integer,
  open_reports integer,
  suspended_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_require_staff();

  return query
    select
      c.id,
      c.slug,
      c.name,
      (select count(*)::int from public.memberships m where m.community_id = c.id),
      (
        select count(*)::int from public.events e
        where e.community_id = c.id and e.status = 'published'
          and e.start_at >= now() and e.start_at < now() + interval '7 days'
      ),
      (select count(*)::int from public.reports r where r.community_id = c.id and r.status <> 'resuelto'),
      c.suspended_at
    from public.communities c
    order by c.name;
end;
$$;

revoke execute on function public.admin_list_communities() from public, anon;
grant execute on function public.admin_list_communities() to authenticated;

-- Every open report, platform-wide, with enough context to link back to
-- the reported content (lib/platform-admin builds the actual URL from
-- target_type/target_id/community_slug).
create function public.admin_list_open_reports()
returns table (
  report_id uuid,
  target_type text,
  target_id uuid,
  community_id uuid,
  community_slug text,
  community_name text,
  target_label text,
  reason text,
  details text,
  status text,
  created_at timestamptz,
  reporter_name text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_require_staff();

  return query
    select
      r.id,
      r.target_type,
      r.target_id,
      r.community_id,
      c.slug,
      c.name,
      case
        when r.target_type = 'user' then coalesce((select p.display_name from public.profiles p where p.user_id = r.target_id), '')
        when r.target_type = 'event' then coalesce((select e.title from public.events e where e.id = r.target_id), '')
        else ''
      end,
      r.reason,
      r.details,
      r.status,
      r.created_at,
      coalesce((select p.display_name from public.profiles p where p.user_id = r.reporter_id), '')
    from public.reports r
    left join public.communities c on c.id = r.community_id
    where r.status <> 'resuelto'
    order by r.created_at desc;
end;
$$;

revoke execute on function public.admin_list_open_reports() from public, anon;
grant execute on function public.admin_list_open_reports() to authenticated;

-- Finds a user to act on by display name (there is no email directory over
-- PostgREST - auth.users isn't exposed - so this mirrors ticket p0gap's
-- search_cohost_candidates, just platform-wide instead of scoped to one
-- event's community).
create function public.admin_search_users(p_query text)
returns table (user_id uuid, display_name text, platform_suspended_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  q text := btrim(coalesce(p_query, ''));
begin
  perform public.admin_require_staff();

  if length(q) < 2 then
    return;
  end if;

  return query
    select p.user_id, p.display_name, u.platform_suspended_at
    from public.profiles p
    join public.users u on u.id = p.user_id
    where p.display_name ilike '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
    order by p.display_name
    limit 20;
end;
$$;

revoke execute on function public.admin_search_users(text) from public, anon;
grant execute on function public.admin_search_users(text) to authenticated;

create function public.admin_suspend_user(p_target_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  clean_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  target_row public.users;
begin
  perform public.admin_require_staff();

  if clean_reason is null then
    raise exception 'hace falta un motivo';
  end if;

  if p_target_user_id = caller then
    raise exception 'no podés suspenderte a vos mismo';
  end if;

  select * into target_row from public.users where id = p_target_user_id for update;
  if target_row.id is null then
    raise exception 'no encontramos a esa persona';
  end if;

  if target_row.platform_suspended_at is not null then
    raise exception 'esa persona ya está suspendida';
  end if;

  update public.users set platform_suspended_at = now() where id = p_target_user_id;

  insert into public.platform_staff_audit_log (actor_id, action, target_user_id, reason)
    values (caller, 'suspend_user', p_target_user_id, clean_reason);
end;
$$;

revoke execute on function public.admin_suspend_user(uuid, text) from public, anon;
grant execute on function public.admin_suspend_user(uuid, text) to authenticated;

create function public.admin_unsuspend_user(p_target_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  clean_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  target_row public.users;
begin
  perform public.admin_require_staff();

  if clean_reason is null then
    raise exception 'hace falta un motivo';
  end if;

  select * into target_row from public.users where id = p_target_user_id for update;
  if target_row.id is null then
    raise exception 'no encontramos a esa persona';
  end if;

  if target_row.platform_suspended_at is null then
    raise exception 'esa persona no está suspendida';
  end if;

  update public.users set platform_suspended_at = null where id = p_target_user_id;

  insert into public.platform_staff_audit_log (actor_id, action, target_user_id, reason)
    values (caller, 'unsuspend_user', p_target_user_id, clean_reason);
end;
$$;

revoke execute on function public.admin_unsuspend_user(uuid, text) from public, anon;
grant execute on function public.admin_unsuspend_user(uuid, text) to authenticated;

create function public.admin_suspend_community(p_target_community_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  clean_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  target_row public.communities;
begin
  perform public.admin_require_staff();

  if clean_reason is null then
    raise exception 'hace falta un motivo';
  end if;

  select * into target_row from public.communities where id = p_target_community_id for update;
  if target_row.id is null then
    raise exception 'no encontramos esa comunidad';
  end if;

  if target_row.suspended_at is not null then
    raise exception 'esa comunidad ya está suspendida';
  end if;

  update public.communities set suspended_at = now() where id = p_target_community_id;

  insert into public.platform_staff_audit_log (actor_id, action, target_community_id, reason)
    values (caller, 'suspend_community', p_target_community_id, clean_reason);
end;
$$;

revoke execute on function public.admin_suspend_community(uuid, text) from public, anon;
grant execute on function public.admin_suspend_community(uuid, text) to authenticated;

create function public.admin_unsuspend_community(p_target_community_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  clean_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  target_row public.communities;
begin
  perform public.admin_require_staff();

  if clean_reason is null then
    raise exception 'hace falta un motivo';
  end if;

  select * into target_row from public.communities where id = p_target_community_id for update;
  if target_row.id is null then
    raise exception 'no encontramos esa comunidad';
  end if;

  if target_row.suspended_at is null then
    raise exception 'esa comunidad no está suspendida';
  end if;

  update public.communities set suspended_at = null where id = p_target_community_id;

  insert into public.platform_staff_audit_log (actor_id, action, target_community_id, reason)
    values (caller, 'unsuspend_community', p_target_community_id, clean_reason);
end;
$$;

revoke execute on function public.admin_unsuspend_community(uuid, text) from public, anon;
grant execute on function public.admin_unsuspend_community(uuid, text) to authenticated;
