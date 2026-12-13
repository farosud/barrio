-- Ticket 023: organizer and admin panels - functions.
-- Every write is a security definer function that re-checks who is calling;
-- there is no raw write policy on any panel table.
--
-- Rules (spec 3.5 and 3.16, Emi's roles: member, trusted host, organizer, admin):
--   - Roles (change_member_role, ticket 005, unchanged): organizers and
--     admins manage roles below admin, only an admin grants or removes
--     admin, nobody changes their own role - which also means the last
--     admin can never demote themself.
--   - Reports: organizers and admins of the report's community; a report
--     about an organizer or admin is admin-only; nobody handles a report
--     about themself.
--   - Suspend: organizers suspend members and trusted hosts for 7 days;
--     admins suspend anyone but themself for 7 or 30 days.
--   - Remove: admins only, never themself, never the last admin.
--   - Settings (name, color, access mode, rules): admins only.

-- Cancels a member's RSVPs on plans that have not started, promoting the
-- waitlist when a "going" spot opens (the same promotion set_rsvp does).
-- INTERNAL: takes any user id.
create function public.release_member_rsvps(p_community_id uuid, p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  released integer := 0;
  rsvp_row record;
  promoted_id uuid;
begin
  for rsvp_row in
    select r.id, r.event_id, r.status
    from public.rsvps r
    join public.events e on e.id = r.event_id
    where r.user_id = p_user_id
      and e.community_id = p_community_id
      and e.start_at > now()
      and r.status in ('going', 'maybe', 'waitlist')
  loop
    update public.rsvps
      set status = 'cancelled', waitlist_position = null, updated_at = now()
      where id = rsvp_row.id;
    released := released + 1;

    if rsvp_row.status = 'going' then
      select id into promoted_id
        from public.rsvps
        where event_id = rsvp_row.event_id and status = 'waitlist'
        order by waitlist_position asc
        limit 1;

      if promoted_id is not null then
        update public.rsvps set status = 'going', waitlist_position = null, updated_at = now() where id = promoted_id;
        insert into public.notifications (user_id, type, payload, dedupe_key)
        values (
          (select user_id from public.rsvps where id = promoted_id), 'rsvp_confirmation',
          jsonb_build_object('event_id', rsvp_row.event_id, 'rsvp_id', promoted_id),
          'rsvp_confirmation:' || promoted_id
        )
        on conflict (dedupe_key) do nothing;
      end if;
    end if;
  end loop;

  return released;
end;
$$;

revoke execute on function public.release_member_rsvps(uuid, uuid) from public, anon, authenticated;

-- True when a report concerns an organizer or admin of its community: the
-- reported person, or the host of the reported plan. Those go to admins.
create function public.report_is_admin_only(p_report_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select exists (
      select 1 from public.memberships m
      where m.community_id = r.community_id
        and m.role in ('organizer', 'admin')
        and m.user_id = case
          when r.target_type = 'user' then r.target_id
          when r.target_type = 'event' then (select e.host_id from public.events e where e.id = r.target_id)
          else null
        end
    )
    from public.reports r
    where r.id = p_report_id
  ), false);
$$;

revoke execute on function public.report_is_admin_only(uuid) from public, anon, authenticated;

-- The person a report is about (the reported user, or a plan's host).
create function public.report_subject_user(p_report_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select case
    when r.target_type = 'user' then r.target_id
    when r.target_type = 'event' then (select e.host_id from public.events e where e.id = r.target_id)
    else null
  end
  from public.reports r
  where r.id = p_report_id;
$$;

revoke execute on function public.report_subject_user(uuid) from public, anon, authenticated;

-- The reports queue. Newest first, open (recibido, en_revision) before
-- resuelto. An organizer never gets rows that concern an organizer or admin;
-- nobody gets rows about themself.
create function public.get_report_queue(p_community_id uuid, p_status text default null)
returns table (
  report_id uuid,
  target_type text,
  target_id uuid,
  target_label text,
  reason text,
  details text,
  status text,
  created_at timestamptz,
  reporter_name text,
  admin_only boolean,
  resolution_note text,
  resolved_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  caller_is_admin boolean;
begin
  if caller is null or not public.is_organizer_or_admin(p_community_id, caller) then
    raise exception 'el panel es solo para organizadores y admins';
  end if;
  caller_is_admin := public.is_community_admin(p_community_id, caller);

  return query
    select
      r.id,
      r.target_type,
      r.target_id,
      case
        when r.target_type = 'user' then coalesce((select p.display_name from public.profiles p where p.user_id = r.target_id), '')
        when r.target_type = 'event' then coalesce((select e.title from public.events e where e.id = r.target_id), '')
        else ''
      end,
      r.reason,
      r.details,
      r.status,
      r.created_at,
      coalesce((select p.display_name from public.profiles p where p.user_id = r.reporter_id), ''),
      public.report_is_admin_only(r.id),
      r.resolution_note,
      r.resolved_at
    from public.reports r
    where r.community_id = p_community_id
      and (p_status is null or r.status = p_status)
      and public.report_subject_user(r.id) is distinct from caller
      and (caller_is_admin or not public.report_is_admin_only(r.id))
    order by (r.status = 'resuelto'), r.created_at desc;
end;
$$;

revoke execute on function public.get_report_queue(uuid, text) from public, anon;
grant execute on function public.get_report_queue(uuid, text) to authenticated;

-- Replaces ticket 016's two-argument set_report_status(): same permission
-- (an organizer or admin of the report's community), plus the panel's rules
-- (admin-only reports, never your own, a note to resolve) and an audit row.
drop function if exists public.set_report_status(uuid, text);

create function public.set_report_status(p_report_id uuid, p_status text, p_note text default null)
returns public.reports
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  report_row public.reports;
  result_row public.reports;
  admin_only boolean;
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if caller is null then
    raise exception 'set_report_status requires an authenticated caller';
  end if;

  if p_status not in ('en_revision', 'resuelto') then
    raise exception 'estado de reporte inválido';
  end if;

  select * into report_row from public.reports where id = p_report_id for update;
  if report_row.id is null then
    raise exception 'reporte no encontrado';
  end if;

  if report_row.community_id is null or not public.is_organizer_or_admin(report_row.community_id, caller) then
    raise exception 'no podés gestionar este reporte';
  end if;

  if public.report_subject_user(report_row.id) = caller then
    raise exception 'no podés gestionar un reporte sobre vos';
  end if;

  admin_only := public.report_is_admin_only(report_row.id);
  if admin_only and not public.is_community_admin(report_row.community_id, caller) then
    raise exception 'no podés gestionar este reporte';
  end if;

  if p_status = 'resuelto' and clean_note is null then
    raise exception 'resolver un reporte requiere una nota';
  end if;

  if report_row.status = p_status and (p_status <> 'resuelto' or report_row.resolution_note is not distinct from clean_note) then
    return report_row;
  end if;

  update public.reports
    set status = p_status,
        resolution_note = case when p_status = 'resuelto' then clean_note else resolution_note end,
        resolved_by = case when p_status = 'resuelto' then caller else null end,
        resolved_at = case when p_status = 'resuelto' then now() else null end
    where id = report_row.id
    returning * into result_row;

  insert into public.panel_audit_log (community_id, actor_id, action, target_user_id, target_id, reason, details, admin_only)
    values (
      report_row.community_id, caller, 'report_status', public.report_subject_user(report_row.id), report_row.id, clean_note,
      jsonb_build_object('from', report_row.status, 'to', p_status, 'report_reason', report_row.reason),
      admin_only
    );

  return result_row;
end;
$$;

revoke execute on function public.set_report_status(uuid, text, text) from public, anon;
grant execute on function public.set_report_status(uuid, text, text) to authenticated;

-- The members list. Organizers and admins see every member, including
-- people they have blocked or who blocked them (moderation must not be
-- blindable by a block), with role, join date and suspension.
create function public.get_panel_members(p_community_id uuid, p_search text default null, p_limit integer default 100)
returns table (user_id uuid, display_name text, role public.member_role, joined_at timestamptz, suspended_until timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or not public.is_organizer_or_admin(p_community_id, caller) then
    raise exception 'el panel es solo para organizadores y admins';
  end if;

  return query
    select m.user_id, coalesce(p.display_name, ''), m.role, m.created_at,
           case when m.suspended_until > now() then m.suspended_until else null end
    from public.memberships m
    left join public.profiles p on p.user_id = m.user_id
    where m.community_id = p_community_id
      and (nullif(btrim(coalesce(p_search, '')), '') is null
           or p.display_name ilike '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%')
    order by (m.role = 'admin') desc, (m.role = 'organizer') desc, p.display_name nulls last
    limit least(greatest(coalesce(p_limit, 100), 1), 200);
end;
$$;

revoke execute on function public.get_panel_members(uuid, text, integer) from public, anon;
grant execute on function public.get_panel_members(uuid, text, integer) to authenticated;

create function public.suspend_member(p_community_id uuid, p_target_user_id uuid, p_days integer, p_reason text)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  caller_role public.member_role;
  target_row public.memberships;
  until_ts timestamptz;
begin
  if caller is null then
    raise exception 'suspend_member requires an authenticated caller';
  end if;

  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'hace falta un motivo';
  end if;

  select m.role into caller_role from public.memberships m
    where m.community_id = p_community_id and m.user_id = caller
      and public.is_organizer_or_admin(p_community_id, caller);
  if caller_role is null then
    raise exception 'solo organizadores y admins pueden suspender';
  end if;

  if p_target_user_id = caller then
    raise exception 'no podés suspenderte a vos mismo';
  end if;

  if p_days not in (7, 30) then
    raise exception 'la suspensión es de 7 o 30 días';
  end if;
  if caller_role = 'organizer' and p_days <> 7 then
    raise exception 'los organizadores suspenden por 7 días';
  end if;

  select * into target_row from public.memberships
    where community_id = p_community_id and user_id = p_target_user_id for update;
  if target_row.id is null then
    raise exception 'esa persona no es parte de la comunidad';
  end if;

  if caller_role = 'organizer' and target_row.role not in ('member', 'trusted_host') then
    raise exception 'no podés suspender a esta persona';
  end if;

  if target_row.suspended_until is not null and target_row.suspended_until > now() then
    raise exception 'esa persona ya está suspendida';
  end if;

  until_ts := now() + make_interval(days => p_days);
  update public.memberships set suspended_until = until_ts, updated_at = now() where id = target_row.id;

  perform public.release_member_rsvps(p_community_id, p_target_user_id);

  insert into public.panel_audit_log (community_id, actor_id, action, target_user_id, reason, details)
    values (p_community_id, caller, 'member_suspend', p_target_user_id, btrim(p_reason),
            jsonb_build_object('days', p_days, 'until', until_ts, 'target_role', target_row.role));

  return until_ts;
end;
$$;

revoke execute on function public.suspend_member(uuid, uuid, integer, text) from public, anon;
grant execute on function public.suspend_member(uuid, uuid, integer, text) to authenticated;

create function public.lift_suspension(p_community_id uuid, p_target_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  caller_role public.member_role;
  target_row public.memberships;
begin
  if caller is null then
    raise exception 'lift_suspension requires an authenticated caller';
  end if;

  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'hace falta un motivo';
  end if;

  select m.role into caller_role from public.memberships m
    where m.community_id = p_community_id and m.user_id = caller
      and public.is_organizer_or_admin(p_community_id, caller);
  if caller_role is null then
    raise exception 'solo organizadores y admins pueden levantar una suspensión';
  end if;

  select * into target_row from public.memberships
    where community_id = p_community_id and user_id = p_target_user_id for update;
  if target_row.id is null or target_row.suspended_until is null or target_row.suspended_until <= now() then
    raise exception 'esa persona no está suspendida';
  end if;

  if caller_role = 'organizer' and target_row.role not in ('member', 'trusted_host') then
    raise exception 'no podés levantar esta suspensión';
  end if;

  update public.memberships set suspended_until = null, updated_at = now() where id = target_row.id;

  insert into public.panel_audit_log (community_id, actor_id, action, target_user_id, reason)
    values (p_community_id, caller, 'member_unsuspend', p_target_user_id, btrim(p_reason));
end;
$$;

revoke execute on function public.lift_suspension(uuid, uuid, text) from public, anon;
grant execute on function public.lift_suspension(uuid, uuid, text) to authenticated;

create function public.remove_member(p_community_id uuid, p_target_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  target_row public.memberships;
begin
  if caller is null then
    raise exception 'remove_member requires an authenticated caller';
  end if;

  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'hace falta un motivo';
  end if;

  if not public.is_community_admin(p_community_id, caller) then
    raise exception 'solo un admin puede remover a alguien';
  end if;

  if p_target_user_id = caller then
    raise exception 'no podés removerte a vos mismo';
  end if;

  select * into target_row from public.memberships
    where community_id = p_community_id and user_id = p_target_user_id for update;
  if target_row.id is null then
    raise exception 'esa persona no es parte de la comunidad';
  end if;

  if target_row.role = 'admin' and public.is_last_admin(p_community_id, p_target_user_id) then
    raise exception 'no se puede remover al último admin';
  end if;

  perform public.release_member_rsvps(p_community_id, p_target_user_id);

  update public.invites set revoked_at = now()
    where community_id = p_community_id and created_by = p_target_user_id and revoked_at is null;

  delete from public.event_cohosts ec
    using public.events e
    where ec.event_id = e.id and e.community_id = p_community_id and ec.user_id = p_target_user_id;

  insert into public.community_removals (community_id, user_id, removed_by, reason)
    values (p_community_id, p_target_user_id, caller, btrim(p_reason))
    on conflict (community_id, user_id) do update set removed_by = caller, reason = btrim(p_reason), created_at = now();

  delete from public.memberships where id = target_row.id;

  insert into public.panel_audit_log (community_id, actor_id, action, target_user_id, reason, details)
    values (p_community_id, caller, 'member_remove', p_target_user_id, btrim(p_reason),
            jsonb_build_object('target_role', target_row.role));
end;
$$;

revoke execute on function public.remove_member(uuid, uuid, text) from public, anon;
grant execute on function public.remove_member(uuid, uuid, text) to authenticated;

-- Lets a removed person back in (they still need an invite or approval).
create function public.reinstate_member(p_community_id uuid, p_target_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'reinstate_member requires an authenticated caller';
  end if;

  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'hace falta un motivo';
  end if;

  if not public.is_community_admin(p_community_id, caller) then
    raise exception 'solo un admin puede volver a habilitar a alguien';
  end if;

  delete from public.community_removals where community_id = p_community_id and user_id = p_target_user_id;
  if not found then
    raise exception 'esa persona no fue removida';
  end if;

  insert into public.panel_audit_log (community_id, actor_id, action, target_user_id, reason)
    values (p_community_id, caller, 'member_reinstate', p_target_user_id, btrim(p_reason));
end;
$$;

revoke execute on function public.reinstate_member(uuid, uuid, text) from public, anon;
grant execute on function public.reinstate_member(uuid, uuid, text) to authenticated;

-- Community settings: name, color (one palette key sets accent and cover,
-- like the creation wizard), who can enter, and the rules text. Admins only.
create function public.update_community_settings(
  p_community_id uuid,
  p_name text,
  p_accent_key text,
  p_access_mode public.community_access_mode,
  p_rules text
)
returns public.communities
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  before_row public.communities;
  result_row public.communities;
  clean_name text := btrim(coalesce(p_name, ''));
  clean_rules text := nullif(btrim(coalesce(p_rules, '')), '');
begin
  if caller is null then
    raise exception 'update_community_settings requires an authenticated caller';
  end if;

  if not public.is_community_admin(p_community_id, caller) then
    raise exception 'solo un admin puede cambiar los ajustes';
  end if;

  if char_length(clean_name) < 2 or char_length(clean_name) > 60 then
    raise exception 'el nombre tiene que tener entre 2 y 60 caracteres';
  end if;

  if p_accent_key is null or p_accent_key not in ('sunset', 'ocean', 'forest', 'berry', 'citrus', 'dusk', 'mint', 'rose') then
    raise exception 'elegí un color de la paleta';
  end if;

  if clean_rules is not null and char_length(clean_rules) > 2000 then
    raise exception 'las reglas pueden tener hasta 2000 caracteres';
  end if;

  select * into before_row from public.communities where id = p_community_id for update;

  update public.communities
    set name = clean_name, accent_key = p_accent_key, cover_key = p_accent_key,
        access_mode = p_access_mode, rules = clean_rules, updated_at = now()
    where id = p_community_id
    returning * into result_row;

  insert into public.panel_audit_log (community_id, actor_id, action, target_id, details)
    values (
      p_community_id, caller, 'settings_update', p_community_id,
      jsonb_build_object(
        'before', jsonb_build_object('name', before_row.name, 'accent_key', before_row.accent_key, 'access_mode', before_row.access_mode, 'rules', before_row.rules),
        'after', jsonb_build_object('name', result_row.name, 'accent_key', result_row.accent_key, 'access_mode', result_row.access_mode, 'rules', result_row.rules)
      )
    );

  return result_row;
end;
$$;

revoke execute on function public.update_community_settings(uuid, text, text, public.community_access_mode, text) from public, anon;
grant execute on function public.update_community_settings(uuid, text, text, public.community_access_mode, text) to authenticated;

-- Panel home numbers, scoped to what the caller may see (an organizer's
-- open-reports count leaves out admin-only reports).
create function public.get_panel_counts(p_community_id uuid)
returns table (open_reports integer, members integer, suspended integer, active_invites integer)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  caller_is_admin boolean;
begin
  if caller is null or not public.is_organizer_or_admin(p_community_id, caller) then
    raise exception 'el panel es solo para organizadores y admins';
  end if;
  caller_is_admin := public.is_community_admin(p_community_id, caller);

  return query
    select
      (select count(*)::int from public.reports r
        where r.community_id = p_community_id and r.status <> 'resuelto'
          and public.report_subject_user(r.id) is distinct from caller
          and (caller_is_admin or not public.report_is_admin_only(r.id))),
      (select count(*)::int from public.memberships m where m.community_id = p_community_id),
      (select count(*)::int from public.memberships m where m.community_id = p_community_id and m.suspended_until > now()),
      (select count(*)::int from public.invites i
        where i.community_id = p_community_id and i.revoked_at is null
          and (i.expires_at is null or i.expires_at > now())
          and (i.max_uses is null or i.use_count < i.max_uses));
end;
$$;

revoke execute on function public.get_panel_counts(uuid) from public, anon;
grant execute on function public.get_panel_counts(uuid) to authenticated;

-- The history page: role changes (ticket 005) and panel actions in one
-- newest-first list, with names. Same visibility as the two tables.
create function public.get_panel_history(p_community_id uuid, p_limit integer default 50)
returns table (
  entry_id uuid,
  kind text,
  actor_name text,
  target_name text,
  reason text,
  details jsonb,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  caller_is_admin boolean;
begin
  if caller is null or not public.is_organizer_or_admin(p_community_id, caller) then
    raise exception 'el panel es solo para organizadores y admins';
  end if;
  caller_is_admin := public.is_community_admin(p_community_id, caller);

  return query
    select h.entry_id, h.kind, h.actor_name, h.target_name, h.reason, h.details, h.created_at
    from (
      select rc.id as entry_id, 'role_change'::text as kind,
             coalesce(pa.display_name, '') as actor_name, coalesce(pt.display_name, '') as target_name,
             rc.reason, jsonb_build_object('from', rc.old_role, 'to', rc.new_role) as details, rc.created_at
      from public.role_changes rc
      left join public.profiles pa on pa.user_id = rc.actor_user_id
      left join public.profiles pt on pt.user_id = rc.target_user_id
      where rc.community_id = p_community_id
      union all
      select al.id, al.action,
             coalesce(pa.display_name, ''), coalesce(pt.display_name, ''),
             al.reason, al.details, al.created_at
      from public.panel_audit_log al
      left join public.profiles pa on pa.user_id = al.actor_id
      left join public.profiles pt on pt.user_id = al.target_user_id
      where al.community_id = p_community_id
        and (caller_is_admin or not al.admin_only)
    ) h
    order by h.created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

revoke execute on function public.get_panel_history(uuid, integer) from public, anon;
grant execute on function public.get_panel_history(uuid, integer) to authenticated;

-- Removed people, for the admin's "volver a habilitar" list. Names come from
-- profiles here because a removed person no longer shares a community with
-- anyone, so the normal profile policy would hide them.
create function public.get_removed_members(p_community_id uuid)
returns table (user_id uuid, display_name text, reason text, removed_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_community_admin(p_community_id, auth.uid()) then
    raise exception 'solo un admin puede ver a quienes fueron removidos';
  end if;
  return query
    select cr.user_id, p.display_name, cr.reason, cr.created_at
    from public.community_removals cr
    left join public.profiles p on p.user_id = cr.user_id
    where cr.community_id = p_community_id
    order by cr.created_at desc;
end;
$$;

revoke execute on function public.get_removed_members(uuid) from public, anon;
grant execute on function public.get_removed_members(uuid) to authenticated;
