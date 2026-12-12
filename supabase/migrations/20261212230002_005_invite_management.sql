-- Ticket 005: per-inviter invite links and rotation.
--
-- Ticket 003 already has get_invite_preview()/redeem_invite() for turning
-- a code into a membership. This migration adds the other side: creating,
-- revoking and rotating codes. All three are security definer with the
-- permission check inside, same shape as redeem_invite().
--
-- Decision (documented here since there's no spec doc in this repo for
-- it): any member can create and manage their own invite link ("per
-- inviter" - the RLS read policy from ticket 002 already says codes are
-- visible to "whoever created the invite", which only makes sense if
-- creating one isn't restricted to organizers/admins). Organizers and
-- admins can additionally revoke or rotate *any* invite in their
-- community, not just their own, since they're the ones who manage members
-- below admin. Rotating keeps the same community, creator, max_uses and
-- expiry, just a fresh code and a reset use_count = 0 - the old code stops
-- working (revoked_at is set) and existing memberships are untouched,
-- because redeeming an invite only ever inserts a membership row; it never
-- deletes one.

create function public.generate_invite_code()
returns text
language sql
volatile
as $$
  select upper(substr(md5(random()::text || clock_timestamp()::text || random()::text), 1, 10));
$$;

create function public.create_invite(
  p_community_id uuid,
  p_max_uses integer default null,
  p_expires_at timestamptz default null
)
returns public.invites
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  new_code text;
  result_row public.invites;
  attempt integer := 0;
begin
  if caller is null then
    raise exception 'create_invite requires an authenticated caller';
  end if;

  if not public.is_member_of(p_community_id, caller) then
    raise exception 'only a member of the community can create an invite for it';
  end if;

  if p_max_uses is not null and p_max_uses <= 0 then
    raise exception 'max_uses must be a positive number';
  end if;

  loop
    new_code := public.generate_invite_code();
    begin
      insert into public.invites (community_id, created_by, code, max_uses, expires_at)
      values (p_community_id, caller, new_code, p_max_uses, p_expires_at)
      returning * into result_row;
      exit;
    exception when unique_violation then
      attempt := attempt + 1;
      if attempt >= 5 then
        raise exception 'could not generate a unique invite code, try again';
      end if;
    end;
  end loop;

  return result_row;
end;
$$;

grant execute on function public.create_invite(uuid, integer, timestamptz) to authenticated;

-- True when `caller` may manage (revoke or rotate) `invite` - its own
-- creator, or an organizer/admin of its community.
create function public.can_manage_invite(invite public.invites, caller uuid)
returns boolean
language sql
stable
as $$
  select invite.created_by = caller or public.is_organizer_or_admin(invite.community_id, caller);
$$;

create function public.revoke_invite(p_invite_id uuid)
returns public.invites
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  found public.invites;
begin
  if caller is null then
    raise exception 'revoke_invite requires an authenticated caller';
  end if;

  select * into found from public.invites where id = p_invite_id for update;
  if found.id is null then
    raise exception 'invite not found';
  end if;

  if not public.can_manage_invite(found, caller) then
    raise exception 'not allowed to revoke this invite';
  end if;

  update public.invites
    set revoked_at = coalesce(revoked_at, now())
    where id = found.id
    returning * into found;

  return found;
end;
$$;

grant execute on function public.revoke_invite(uuid) to authenticated;

create function public.rotate_invite_link(p_invite_id uuid)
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
      insert into public.invites (community_id, created_by, code, max_uses, expires_at)
      values (old_invite.community_id, old_invite.created_by, new_code, old_invite.max_uses, old_invite.expires_at)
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
