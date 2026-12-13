-- Ticket 026: demotion on an upheld safety report, and the panel history
-- showing automatic role changes.
--
-- Touches (re-created, nothing else changed):
--   - set_report_status (ticket 023): new optional p_upheld. Resolving with
--     p_upheld = true marks the report upheld; if it is a safety report
--     (unsafe or harassment) about a trusted host of that community, the
--     person is demoted to member right away and the role change is logged
--     with the organizer who resolved it as the actor. Resolving is final:
--     an already resolved report is returned unchanged.
--   - get_panel_history (ticket 023): an automatic role change has no actor
--     name; it shows as "automático".

drop function public.set_report_status(uuid, text, text);

create function public.set_report_status(p_report_id uuid, p_status text, p_note text default null, p_upheld boolean default null)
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
  subject uuid;
  subject_role public.member_role;
  demoted boolean := false;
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

  subject := public.report_subject_user(report_row.id);
  if subject = caller then
    raise exception 'no podés gestionar un reporte sobre vos';
  end if;

  admin_only := public.report_is_admin_only(report_row.id);
  if admin_only and not public.is_community_admin(report_row.community_id, caller) then
    raise exception 'no podés gestionar este reporte';
  end if;

  if p_status = 'resuelto' and clean_note is null then
    raise exception 'resolver un reporte requiere una nota';
  end if;

  if report_row.status = 'resuelto' or (report_row.status = p_status and p_status <> 'resuelto') then
    return report_row;
  end if;

  update public.reports
    set status = p_status,
        resolution_note = case when p_status = 'resuelto' then clean_note else resolution_note end,
        resolved_by = case when p_status = 'resuelto' then caller else null end,
        resolved_at = case when p_status = 'resuelto' then now() else null end,
        upheld = case when p_status = 'resuelto' then coalesce(p_upheld, false) else null end
    where id = report_row.id
    returning * into result_row;

  if p_status = 'resuelto' and coalesce(p_upheld, false) and report_row.reason in ('unsafe', 'harassment') and subject is not null then
    select m.role into subject_role from public.memberships m
      where m.community_id = report_row.community_id and m.user_id = subject for update;
    if subject_role = 'trusted_host' then
      update public.memberships set role = 'member', updated_at = now()
        where community_id = report_row.community_id and user_id = subject;
      insert into public.role_changes (community_id, target_user_id, actor_user_id, old_role, new_role, reason)
        values (report_row.community_id, subject, caller, 'trusted_host', 'member', 'reporte de seguridad confirmado');
      demoted := true;
    end if;
  end if;

  insert into public.panel_audit_log (community_id, actor_id, action, target_user_id, target_id, reason, details, admin_only)
    values (
      report_row.community_id, caller, 'report_status', subject, report_row.id, clean_note,
      jsonb_build_object('from', report_row.status, 'to', p_status, 'report_reason', report_row.reason,
                         'upheld', coalesce(p_upheld, false), 'demoted', demoted),
      admin_only
    );

  return result_row;
end;
$$;

revoke execute on function public.set_report_status(uuid, text, text, boolean) from public, anon;
grant execute on function public.set_report_status(uuid, text, text, boolean) to authenticated;

create or replace function public.get_panel_history(p_community_id uuid, p_limit integer default 50)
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
             case when rc.automatic then 'automático' else coalesce(pa.display_name, '') end as actor_name,
             coalesce(pt.display_name, '') as target_name,
             rc.reason, jsonb_build_object('from', rc.old_role, 'to', rc.new_role, 'automatic', rc.automatic) as details, rc.created_at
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
