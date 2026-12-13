-- Ticket 018: the admin side of waves. Admins only (not organizers) create,
-- reschedule, open and close waves and attach links. Every function answers
-- an unknown wave and a wave of someone else's community with the same
-- message, so a wave id says nothing about other communities.
--
-- Limits (so waves cannot be used to spam):
--   - 10 waves not yet closed per community, 5 created per 24 hours
--   - 20 links per wave
--   - 3 waves opened per community per rolling 24 hours
--   - opening notifies only people who asked to wait (wave_waitlist), once per
--     person per wave, at most the wave's size, the earliest first
--   - nobody with a block either way with the admin who opens, or with the
--     person who made the link they waited on, is notified; nothing in the
--     result or the notice says who was skipped

create or replace function public.wave_for_admin(p_wave_id uuid, p_lock boolean default true)
returns public.waves
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  w public.waves;
begin
  if caller is null then
    raise exception 'wave functions require an authenticated caller';
  end if;

  if p_lock then
    select * into w from public.waves x where x.id = p_wave_id for update;
  else
    select * into w from public.waves x where x.id = p_wave_id;
  end if;

  if w.id is null or not public.is_community_admin(w.community_id, caller) then
    raise exception 'no encontramos esa tanda';
  end if;

  return w;
end;
$$;

revoke execute on function public.wave_for_admin(uuid, boolean) from public, anon, authenticated;

create or replace function public.create_wave(
  p_community_id uuid,
  p_name text,
  p_cohort_tag text,
  p_size integer,
  p_opens_at timestamptz default null
)
returns public.waves
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  clean_name text := btrim(coalesce(p_name, ''));
  clean_tag text := lower(btrim(coalesce(p_cohort_tag, '')));
  result public.waves;
begin
  if caller is null then
    raise exception 'create_wave requires an authenticated caller';
  end if;

  if not public.is_community_admin(p_community_id, caller) then
    raise exception 'solo las y los admins manejan las tandas';
  end if;

  if char_length(clean_name) not between 1 and 60 then
    raise exception 'ponele un nombre a la tanda (hasta 60 caracteres)';
  end if;
  if clean_tag !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(clean_tag) > 30 then
    raise exception 'la etiqueta usa minúsculas, números y guiones (hasta 30 caracteres)';
  end if;
  if p_size is null or p_size not between 1 and 5000 then
    raise exception 'el tamaño de la tanda va de 1 a 5000';
  end if;
  if p_opens_at is not null and p_opens_at <= now() then
    raise exception 'la fecha de apertura tiene que ser futura';
  end if;

  -- Serialize creations per community so the limits below hold under concurrent calls.
  perform 1 from public.communities c where c.id = p_community_id for update;

  if (select count(*) from public.waves w where w.community_id = p_community_id and w.status <> 'closed') >= 10 then
    raise exception 'ya hay 10 tandas activas. cerrá una antes de crear otra';
  end if;
  if (select count(*) from public.waves w where w.community_id = p_community_id and w.created_at > now() - interval '24 hours') >= 5 then
    raise exception 'creaste muchas tandas hoy. probá de nuevo mañana';
  end if;

  begin
    insert into public.waves (community_id, name, cohort_tag, size, opens_at, created_by)
    values (p_community_id, clean_name, clean_tag, p_size, p_opens_at, caller)
    returning * into result;
  exception when unique_violation then
    raise exception 'ya hay una tanda con ese nombre';
  end;

  return result;
end;
$$;

grant execute on function public.create_wave(uuid, text, text, integer, timestamptz) to authenticated;

-- Change the planned open date of a wave that has not opened. null clears it.
create or replace function public.reschedule_wave(p_wave_id uuid, p_opens_at timestamptz)
returns public.waves
language plpgsql
security definer
set search_path = public
as $$
declare
  w public.waves := public.wave_for_admin(p_wave_id);
begin
  if w.status <> 'scheduled' then
    raise exception 'solo se puede cambiar la fecha de una tanda que todavía no abrió';
  end if;
  if p_opens_at is not null and p_opens_at <= now() then
    raise exception 'la fecha de apertura tiene que ser futura';
  end if;

  update public.waves set opens_at = p_opens_at where id = w.id returning * into w;
  return w;
end;
$$;

grant execute on function public.reschedule_wave(uuid, timestamptz) to authenticated;

-- Attach an existing link of the same community to a wave. There is no
-- detach: taking a link out of a closed-off wave would switch it on, so to
-- stop a link, revoke it.
create or replace function public.attach_invite_to_wave(p_invite_id uuid, p_wave_id uuid)
returns public.invites
language plpgsql
security definer
set search_path = public
as $$
declare
  w public.waves := public.wave_for_admin(p_wave_id);
  inv public.invites;
begin
  if w.status = 'closed' then
    raise exception 'esa tanda ya se cerró';
  end if;

  select * into inv from public.invites i where i.id = p_invite_id for update;
  if inv.id is null or inv.community_id <> w.community_id then
    raise exception 'no encontramos ese link';
  end if;
  if inv.revoked_at is not null then
    raise exception 'ese link está revocado';
  end if;
  if inv.wave_id is not null and inv.wave_id <> w.id then
    raise exception 'ese link ya es de otra tanda';
  end if;
  if inv.wave_id is distinct from w.id
     and (select count(*) from public.invites i where i.wave_id = w.id) >= 20 then
    raise exception 'una tanda puede tener hasta 20 links';
  end if;

  update public.invites set wave_id = w.id where id = inv.id returning * into inv;
  return inv;
end;
$$;

grant execute on function public.attach_invite_to_wave(uuid, uuid) to authenticated;

-- A fresh link made by the admin, already in the wave.
create or replace function public.create_wave_invite(p_wave_id uuid, p_max_uses integer default null)
returns public.invites
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  w public.waves := public.wave_for_admin(p_wave_id);
  result public.invites;
  attempt integer := 0;
begin
  if w.status = 'closed' then
    raise exception 'esa tanda ya se cerró';
  end if;
  if p_max_uses is not null and p_max_uses <= 0 then
    raise exception 'los usos tienen que ser un número positivo';
  end if;
  if (select count(*) from public.invites i where i.wave_id = w.id) >= 20 then
    raise exception 'una tanda puede tener hasta 20 links';
  end if;

  loop
    begin
      insert into public.invites (community_id, created_by, code, max_uses, wave_id)
      values (w.community_id, caller, public.generate_invite_code(), p_max_uses, w.id)
      returning * into result;
      exit;
    exception when unique_violation then
      attempt := attempt + 1;
      if attempt >= 5 then
        raise exception 'no pudimos generar el link, probá de nuevo';
      end if;
    end;
  end loop;

  return result;
end;
$$;

grant execute on function public.create_wave_invite(uuid, integer) to authenticated;

-- Open a wave in one action: its links start working and the people waiting
-- are told ('wave_open' notice, in the app only). 'opened' or 'already_open'.
create or replace function public.open_wave(p_wave_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  w public.waves := public.wave_for_admin(p_wave_id);
  community_row public.communities;
begin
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

grant execute on function public.open_wave(uuid) to authenticated;

-- Close a wave: its links stop working for new people. Members who joined
-- keep their membership and tag. 'closed' or 'already_closed'.
create or replace function public.close_wave(p_wave_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  w public.waves := public.wave_for_admin(p_wave_id);
begin
  if w.status = 'closed' then
    return 'already_closed';
  end if;

  update public.waves set status = 'closed', closed_at = now() where id = w.id;
  return 'closed';
end;
$$;

grant execute on function public.close_wave(uuid) to authenticated;

-- Signed-in callers only; the functions above re-check who is calling.
revoke execute on function public.create_wave(uuid, text, text, integer, timestamptz) from public, anon;
revoke execute on function public.reschedule_wave(uuid, timestamptz) from public, anon;
revoke execute on function public.attach_invite_to_wave(uuid, uuid) from public, anon;
revoke execute on function public.create_wave_invite(uuid, integer) from public, anon;
revoke execute on function public.open_wave(uuid) from public, anon;
revoke execute on function public.close_wave(uuid) from public, anon;
revoke execute on function public.wait_for_wave(text) from public, anon;
