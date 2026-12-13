-- Ticket 026: automatic trusted-host promotion.
--
-- Rules (spec 3.5, "moving up and down"), mirrored by lib/promotion/rules.ts:
--   - at least 2 hosted plans (published, not cancelled, already ended);
--   - an average host rating of 4.0 or more from at least 6 responses
--     (feedback.host_rating, over all of those plans);
--   - 30 or more days in the community;
--   - no upheld report about them in that community;
--   - never someone who was already demoted from trusted host here (an
--     organizer's decision, or an upheld safety report, is not undone by a job).
-- Only plain members are promoted; the community must be on 'auto'.
-- Nothing here is callable by members: the job runs as service_role, and the
-- on-demand button goes through run_trusted_host_promotion() (admins only).

create function public.trusted_host_stats(p_community_id uuid, p_user_id uuid, p_now timestamptz)
returns table (
  hosted_plans integer,
  responses integer,
  avg_host_rating numeric,
  days_in_community integer,
  upheld_reports integer,
  was_demoted boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*)::int from public.events e
      where e.community_id = p_community_id and e.host_id = p_user_id
        and e.status = 'published' and public.event_effective_end_at(e.id) <= p_now),
    (select count(*)::int from public.feedback f
      join public.events e on e.id = f.event_id
      where e.community_id = p_community_id and e.host_id = p_user_id
        and e.status = 'published' and public.event_effective_end_at(e.id) <= p_now),
    (select avg(f.host_rating) from public.feedback f
      join public.events e on e.id = f.event_id
      where e.community_id = p_community_id and e.host_id = p_user_id
        and e.status = 'published' and public.event_effective_end_at(e.id) <= p_now),
    coalesce((select floor(extract(epoch from (p_now - m.created_at)) / 86400)::int
      from public.memberships m where m.community_id = p_community_id and m.user_id = p_user_id), 0),
    (select count(*)::int from public.reports r
      where r.community_id = p_community_id and r.upheld
        and public.report_subject_user(r.id) = p_user_id),
    exists (select 1 from public.role_changes rc
      where rc.community_id = p_community_id and rc.target_user_id = p_user_id
        and rc.old_role = 'trusted_host' and rc.new_role <> 'trusted_host');
$$;

revoke execute on function public.trusted_host_stats(uuid, uuid, timestamptz) from public, anon, authenticated;

create function public.trusted_host_eligible(p_community_id uuid, p_user_id uuid, p_now timestamptz)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select s.hosted_plans >= 2
     and s.responses >= 6
     and coalesce(s.avg_host_rating, 0) >= 4.0
     and s.days_in_community >= 30
     and s.upheld_reports = 0
     and not s.was_demoted
  from public.trusted_host_stats(p_community_id, p_user_id, p_now) s;
$$;

revoke execute on function public.trusted_host_eligible(uuid, uuid, timestamptz) from public, anon, authenticated;

-- Promotes every eligible plain member of one community. Does nothing in a
-- manual community. Idempotent: a promoted member is no longer a plain
-- member, so a second run finds nobody new. Returns how many were promoted.
create function public.promote_trusted_hosts_for(p_community_id uuid, p_now timestamptz)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  candidate record;
  promoted integer := 0;
begin
  if not exists (
    select 1 from public.communities c where c.id = p_community_id and c.trusted_host_promotion = 'auto'
  ) then
    return 0;
  end if;

  for candidate in
    select m.id, m.user_id
    from public.memberships m
    where m.community_id = p_community_id
      and m.role = 'member'
      and (m.suspended_until is null or m.suspended_until <= p_now)
      and public.trusted_host_eligible(p_community_id, m.user_id, p_now)
    for update of m
  loop
    update public.memberships set role = 'trusted_host', updated_at = now() where id = candidate.id;
    insert into public.role_changes (community_id, target_user_id, actor_user_id, old_role, new_role, reason, automatic)
      values (p_community_id, candidate.user_id, null, 'member', 'trusted_host',
              'cumple las reglas: 2+ planes, 4.0+ de promedio con 6+ respuestas, 30+ días y sin reportes confirmados', true);
    promoted := promoted + 1;
  end loop;

  return promoted;
end;
$$;

revoke execute on function public.promote_trusted_hosts_for(uuid, timestamptz) from public, anon, authenticated;

-- The nightly job (pnpm job:reminders). service_role only, like
-- mark_due_no_shows(): every community on 'auto'.
create function public.promote_trusted_hosts(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  community record;
  total integer := 0;
begin
  for community in select c.id from public.communities c where c.trusted_host_promotion = 'auto' loop
    total := total + public.promote_trusted_hosts_for(community.id, p_now);
  end loop;
  return total;
end;
$$;

revoke execute on function public.promote_trusted_hosts(timestamptz) from public, anon, authenticated;
grant execute on function public.promote_trusted_hosts(timestamptz) to service_role;

-- On-demand run for one community, from the panel. Admins only; refuses in
-- manual mode (so "manual promotes nobody automatically" holds here too).
create function public.run_trusted_host_promotion(p_community_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_community_admin(p_community_id, auth.uid()) then
    raise exception 'solo un admin puede revisar las promociones';
  end if;
  if not exists (
    select 1 from public.communities c where c.id = p_community_id and c.trusted_host_promotion = 'auto'
  ) then
    raise exception 'la promoción automática está apagada en esta comunidad';
  end if;
  return public.promote_trusted_hosts_for(p_community_id, now());
end;
$$;

revoke execute on function public.run_trusted_host_promotion(uuid) from public, anon;
grant execute on function public.run_trusted_host_promotion(uuid) to authenticated;

-- Switch between 'auto' and 'manual'. Admins only; audited like the other settings.
create function public.set_trusted_host_promotion(p_community_id uuid, p_mode text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  before_mode text;
begin
  if caller is null or not public.is_community_admin(p_community_id, caller) then
    raise exception 'solo un admin puede cambiar los ajustes';
  end if;
  if p_mode not in ('auto', 'manual') then
    raise exception 'modo de promoción inválido';
  end if;

  select c.trusted_host_promotion into before_mode from public.communities c where c.id = p_community_id for update;
  if before_mode is null then
    raise exception 'comunidad no encontrada';
  end if;
  if before_mode = p_mode then
    return p_mode;
  end if;

  update public.communities set trusted_host_promotion = p_mode where id = p_community_id;
  insert into public.panel_audit_log (community_id, actor_id, action, details)
    values (p_community_id, caller, 'settings_update',
            jsonb_build_object('before', jsonb_build_object('trusted_host_promotion', before_mode),
                               'after', jsonb_build_object('trusted_host_promotion', p_mode)));
  return p_mode;
end;
$$;

revoke execute on function public.set_trusted_host_promotion(uuid, text) from public, anon;
grant execute on function public.set_trusted_host_promotion(uuid, text) to authenticated;
