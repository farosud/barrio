-- Emi, 13 Dec 2026: waves open automatically on their open date.
--
-- Ticket 018 opened a wave only when an admin pressed the button
-- (open_wave()). Now a scheduled wave whose opens_at has passed is opened by
-- open_due_waves(), run by `pnpm job:waves` (and by `pnpm job:reminders`).
-- Admins can still open a wave by hand, before or after its date.
--
-- Same path: the body of open_wave() moves into open_wave_with_opener(),
-- which both the manual open and the job call. The only difference is who
-- counts as "the admin who opens" for the block rule: the admin pressing the
-- button, or, for the job, the admin who created the wave (blocks either way
-- with that admin, or with the owner of the link the person waited on, skip
-- the notice, exactly as before).
--
-- Idempotent: only 'scheduled' waves are picked, rows are locked (skip
-- locked) and re-checked, and an already open wave returns 'already_open'
-- without writing anything. The waitlist notices stay once per person per
-- wave (notified_at).
--
-- Limits: the 3-openings-per-community-per-24-hours limit still applies. A
-- due wave over the limit stays scheduled and opens on a later run. If the
-- wave's creator is no longer an admin of the community, the job leaves the
-- wave for an admin to open by hand, so a former admin's block list is not
-- used for the notices.

create function public.open_wave_with_opener(p_wave_id uuid, p_opener uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := p_opener;
  w public.waves;
  community_row public.communities;
begin
  select * into w from public.waves x where x.id = p_wave_id for update;
  if w.id is null then
    raise exception 'no encontramos esa tanda';
  end if;

  if w.status = 'open' then
    return 'already_open';
  end if;
  if w.status = 'closed' then
    raise exception 'esa tanda ya se cerró';
  end if;

  perform 1 from public.communities c where c.id = w.community_id for update;
  if (select count(*) from public.waves x where x.community_id = w.community_id and x.opened_at > now() - interval '24 hours') >= 3 then
    raise exception 'ya abriste 3 tandas hoy. probá de nuevo mañana';
  end if;

  select * into community_row from public.communities c where c.id = w.community_id;

  update public.waves set status = 'open', opened_at = now() where id = w.id;

  -- The earliest waiting people, up to the wave's size. The link in the
  -- notice is the one they waited on while it still works, else the oldest
  -- working link of the wave; with neither there is nothing to send.
  with candidates as (
    select
      q.user_id,
      coalesce(
        (select i.code from public.invites i
          where i.id = q.invite_id and i.wave_id = w.id and i.revoked_at is null
            and (i.expires_at is null or i.expires_at > now())
            and (i.max_uses is null or i.use_count < i.max_uses)),
        (select i2.code from public.invites i2
          where i2.wave_id = w.id and i2.revoked_at is null
            and (i2.expires_at is null or i2.expires_at > now())
            and (i2.max_uses is null or i2.use_count < i2.max_uses)
          order by i2.created_at limit 1)
      ) as code,
      (select i3.created_by from public.invites i3 where i3.id = q.invite_id) as link_owner
    from public.wave_waitlist q
    where q.wave_id = w.id
      and q.notified_at is null
      and not public.is_member_of(w.community_id, q.user_id)
    order by q.created_at, q.user_id
  ),
  eligible as (
    select c.user_id, c.code
    from candidates c
    where c.code is not null
      and not public.has_block_between(caller, c.user_id)
      and (c.link_owner is null or not public.has_block_between(c.link_owner, c.user_id))
    limit w.size
  ),
  noticed as (
    insert into public.notifications (user_id, type, payload)
    select e.user_id, 'wave_open',
      jsonb_build_object(
        'community_id', community_row.id,
        'community_slug', community_row.slug,
        'community_name', community_row.name,
        'invite_code', e.code
      )
    from eligible e
    returning user_id
  )
  update public.wave_waitlist q
    set notified_at = now()
    where q.wave_id = w.id and q.user_id in (select user_id from noticed);

  return 'opened';
end;
$$;

revoke execute on function public.open_wave_with_opener(uuid, uuid) from public, anon, authenticated, service_role;

-- Manual open, unchanged for callers: admin check, then the shared body.
create or replace function public.open_wave(p_wave_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  w public.waves := public.wave_for_admin(p_wave_id);
begin
  return public.open_wave_with_opener(w.id, auth.uid());
end;
$$;

-- The job: opens every scheduled wave whose open date has passed.
-- Returns how many waves it opened.
create function public.open_due_waves(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  due record;
  opened integer := 0;
begin
  for due in
    select w.id, w.community_id, w.created_by
    from public.waves w
    where w.status = 'scheduled'
      and w.opens_at is not null
      and w.opens_at <= p_now
    order by w.opens_at, w.id
  loop
    -- Lock and re-check: a concurrent run or a manual open may have won.
    perform 1 from public.waves x
      where x.id = due.id and x.status = 'scheduled' and x.opens_at is not null and x.opens_at <= p_now
      for update skip locked;
    if not found then
      continue;
    end if;

    if not public.is_community_admin(due.community_id, due.created_by) then
      continue;
    end if;

    begin
      if public.open_wave_with_opener(due.id, due.created_by) = 'opened' then
        opened := opened + 1;
      end if;
    exception when raise_exception then
      -- Over the daily limit: leave it scheduled for a later run.
      if sqlerrm <> 'ya abriste 3 tandas hoy. probá de nuevo mañana' then
        raise;
      end if;
    end;
  end loop;

  return opened;
end;
$$;

revoke execute on function public.open_due_waves(timestamptz) from public, anon, authenticated;
grant execute on function public.open_due_waves(timestamptz) to service_role;

create index if not exists waves_scheduled_opens_at_idx on public.waves (opens_at) where status = 'scheduled';
