-- Ticket 018: a link attached to a wave works only while its wave is open
-- and has room. Re-creates three invite functions on top of their latest
-- versions:
--   - get_invite_preview (003): same columns, three new reasons.
--   - redeem_invite (017): the wave check, then the wave tag on the new member.
--   - rotate_invite_link (005): the new link stays in the same wave.

-- null when the wave allows joining, otherwise why not. Internal helper.
create or replace function public.invite_wave_reason(p_wave_id uuid)
returns public.invite_preview_reason
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  w public.waves;
begin
  if p_wave_id is null then
    return null;
  end if;

  select * into w from public.waves where id = p_wave_id;
  if w.id is null then
    return null;
  end if;

  if w.status = 'scheduled' then
    return 'not_open_yet'::public.invite_preview_reason;
  end if;
  if w.status = 'closed' then
    return 'wave_closed'::public.invite_preview_reason;
  end if;
  if (select count(*) from public.wave_members m where m.wave_id = w.id) >= w.size then
    return 'wave_full'::public.invite_preview_reason;
  end if;
  return null;
end;
$$;

revoke execute on function public.invite_wave_reason(uuid) from public, anon, authenticated;

create or replace function public.get_invite_preview(invite_code text)
returns table (
  is_valid boolean,
  reason public.invite_preview_reason,
  community_id uuid,
  community_name text,
  community_slug text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  found public.invites;
  why public.invite_preview_reason;
begin
  select * into found from public.invites i where i.code = invite_code;

  if found.id is null then
    return query select false, 'not_found'::public.invite_preview_reason, null::uuid, null::text, null::text;
    return;
  end if;

  why := case
    when found.revoked_at is not null then 'revoked'::public.invite_preview_reason
    when found.expires_at is not null and found.expires_at < now() then 'expired'::public.invite_preview_reason
    when found.max_uses is not null and found.use_count >= found.max_uses then 'maxed_out'::public.invite_preview_reason
    else public.invite_wave_reason(found.wave_id)
  end;

  return query
    select why is null, why, c.id, c.name, c.slug
    from public.communities c
    where c.id = found.community_id;
end;
$$;

grant execute on function public.get_invite_preview(text) to anon, authenticated;

create or replace function public.redeem_invite(invite_code text)
returns table (
  joined boolean,
  reason public.invite_preview_reason,
  community_id uuid,
  community_name text,
  community_slug text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  found public.invites;
  caller uuid := auth.uid();
  granted_role public.member_role;
  wave_row public.waves;
  wave_why public.invite_preview_reason;
begin
  if caller is null then
    raise exception 'redeem_invite requires an authenticated caller';
  end if;

  select * into found from public.invites i where i.code = invite_code for update;

  if found.id is null then
    return query select false, 'not_found'::public.invite_preview_reason, null::uuid, null::text, null::text;
    return;
  end if;

  if found.revoked_at is not null then
    return query
      select false, 'revoked'::public.invite_preview_reason, c.id, c.name, c.slug
      from public.communities c where c.id = found.community_id;
    return;
  end if;

  if found.expires_at is not null and found.expires_at < now() then
    return query
      select false, 'expired'::public.invite_preview_reason, c.id, c.name, c.slug
      from public.communities c where c.id = found.community_id;
    return;
  end if;

  if found.max_uses is not null and found.use_count >= found.max_uses then
    return query
      select false, 'maxed_out'::public.invite_preview_reason, c.id, c.name, c.slug
      from public.communities c where c.id = found.community_id;
    return;
  end if;

  -- A wave link: lock the wave so two people cannot take its last place at
  -- once, then check it is open and has room.
  if found.wave_id is not null then
    select * into wave_row from public.waves w where w.id = found.wave_id for update;
    wave_why := public.invite_wave_reason(found.wave_id);
    if wave_why is not null then
      return query
        select false, wave_why, c.id, c.name, c.slug
        from public.communities c where c.id = found.community_id;
      return;
    end if;
  end if;

  if not exists (
    select 1 from public.memberships m
    where m.community_id = found.community_id and m.user_id = caller
  ) then
    granted_role := case
      when found.role = 'organizer' and public.is_community_admin(found.community_id, found.created_by) then 'organizer'::public.member_role
      else 'member'::public.member_role
    end;

    insert into public.memberships (community_id, user_id, role, conduct_accepted_at)
      values (found.community_id, caller, granted_role, (select u.conduct_accepted_at from public.users u where u.id = caller));
    update public.invites set use_count = use_count + 1 where id = found.id;

    if found.wave_id is not null then
      insert into public.wave_members (community_id, user_id, wave_id, wave_tag)
        values (found.community_id, caller, wave_row.id, wave_row.cohort_tag)
        on conflict on constraint wave_members_pkey do nothing;
    end if;
  end if;

  return query
    select true, null::public.invite_preview_reason, c.id, c.name, c.slug
    from public.communities c where c.id = found.community_id;
end;
$$;

grant execute on function public.redeem_invite(text) to authenticated;

create or replace function public.rotate_invite_link(p_invite_id uuid)
returns public.invites
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  old_invite public.invites;
  new_invite public.invites;
  new_code text;
  attempt integer := 0;
begin
  if caller is null then
    raise exception 'rotate_invite_link requires an authenticated caller';
  end if;

  select * into old_invite from public.invites where id = p_invite_id for update;
  if old_invite.id is null then
    raise exception 'invite not found';
  end if;

  if not public.can_manage_invite(old_invite, caller) then
    raise exception 'not allowed to rotate this invite';
  end if;

  update public.invites
    set revoked_at = coalesce(revoked_at, now())
    where id = old_invite.id;

  loop
    new_code := public.generate_invite_code();
    begin
      insert into public.invites (community_id, created_by, code, max_uses, expires_at, wave_id)
      values (old_invite.community_id, old_invite.created_by, new_code, old_invite.max_uses, old_invite.expires_at, old_invite.wave_id)
      returning * into new_invite;
      exit;
    exception when unique_violation then
      attempt := attempt + 1;
      if attempt >= 5 then
        raise exception 'could not generate a unique invite code, try again';
      end if;
    end;
  end loop;

  return new_invite;
end;
$$;

grant execute on function public.rotate_invite_link(uuid) to authenticated;

-- "Avisame cuando abra": a verified person holding a link to a wave that has
-- not opened asks to be told when it does. The answer never depends on
-- blocks (they only decide who a notice goes to, when the wave opens).
--   waiting          - on the list (or already was)
--   already_member   - nothing to wait for
--   not_waiting      - the wave is already open or closed, nothing to wait for
--   too_many_waiting - 5 open waits at once is the limit
--   not_available    - unknown, revoked or expired link, or a link with no wave
create or replace function public.wait_for_wave(p_invite_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  found public.invites;
  wave_row public.waves;
begin
  if caller is null then
    raise exception 'wait_for_wave requires an authenticated caller';
  end if;

  if not exists (select 1 from public.users u where u.id = caller and u.email_verified_at is not null) then
    raise exception 'confirmá tu email primero';
  end if;

  select * into found from public.invites i where i.code = p_invite_code;
  if found.id is null
     or found.revoked_at is not null
     or (found.expires_at is not null and found.expires_at < now())
     or found.wave_id is null then
    return 'not_available';
  end if;

  select * into wave_row from public.waves w where w.id = found.wave_id;

  if public.is_member_of(found.community_id, caller) then
    return 'already_member';
  end if;

  if wave_row.status <> 'scheduled' then
    return 'not_waiting';
  end if;

  if exists (select 1 from public.wave_waitlist q where q.wave_id = wave_row.id and q.user_id = caller) then
    return 'waiting';
  end if;

  if (select count(*) from public.wave_waitlist q where q.user_id = caller and q.notified_at is null) >= 5 then
    return 'too_many_waiting';
  end if;

  insert into public.wave_waitlist (wave_id, user_id, invite_id) values (wave_row.id, caller, found.id);
  return 'waiting';
end;
$$;

grant execute on function public.wait_for_wave(text) to authenticated;
