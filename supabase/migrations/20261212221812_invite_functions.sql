-- Ticket 003: invite landing and redemption.
--
-- A prospective member hitting an invite link has no session yet, so they
-- cannot read `public.invites` under its ticket 002 RLS policy (creator or
-- organizer/admin only). These two security definer functions are the only
-- way in: get_invite_preview() is a safe, anonymous-callable read (just
-- enough to show "te invitaron a <comunidad>" or the error copy) and
-- redeem_invite() is the only way an invite ever turns into a membership
-- row - never a direct insert into `memberships`.

create type public.invite_preview_reason as enum ('not_found', 'expired', 'revoked', 'maxed_out');

create function public.get_invite_preview(invite_code text)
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
begin
  select * into found from public.invites i where i.code = invite_code;

  if found.id is null then
    return query select false, 'not_found'::public.invite_preview_reason, null::uuid, null::text, null::text;
    return;
  end if;

  return query
    select
      case
        when found.revoked_at is not null then false
        when found.expires_at is not null and found.expires_at < now() then false
        when found.max_uses is not null and found.use_count >= found.max_uses then false
        else true
      end,
      case
        when found.revoked_at is not null then 'revoked'::public.invite_preview_reason
        when found.expires_at is not null and found.expires_at < now() then 'expired'::public.invite_preview_reason
        when found.max_uses is not null and found.use_count >= found.max_uses then 'maxed_out'::public.invite_preview_reason
        else null
      end,
      c.id, c.name, c.slug
    from public.communities c
    where c.id = found.community_id;
end;
$$;

grant execute on function public.get_invite_preview(text) to anon, authenticated;

-- Joins the calling member (auth.uid()) to the invite's community. Call
-- only after the member has verified their email (ticket 003 acceptance:
-- "an invite link with a valid code adds the verified user to that
-- community") - this function itself does not check verification, the
-- caller (lib/auth) does, same split as the rest of lib/policy.
create function public.redeem_invite(invite_code text)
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

  if not exists (
    select 1 from public.memberships m
    where m.community_id = found.community_id and m.user_id = caller
  ) then
    insert into public.memberships (community_id, user_id, role) values (found.community_id, caller, 'member');
    update public.invites set use_count = use_count + 1 where id = found.id;
  end if;

  return query
    select true, null::public.invite_preview_reason, c.id, c.name, c.slug
    from public.communities c where c.id = found.community_id;
end;
$$;

grant execute on function public.redeem_invite(text) to authenticated;
