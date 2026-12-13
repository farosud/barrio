-- Ticket 017: access mode enforcement on joining, for real. An invite
-- always works regardless of access_mode (that's the whole point of
-- invite_only and, until ticket 019 builds join requests, of request
-- communities too - see redeem_invite()). This is the other door: joining
-- *without* an invite, by slug alone, which this function allows only for
-- access_mode = 'public'. A 'request' community reports that a request is
-- needed (ticket 019's job to fulfil) and an 'invite_only' one simply
-- refuses - neither ever creates a membership row.
create function public.join_public_community(p_slug text)
returns table (
  joined boolean,
  outcome text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  found public.communities;
begin
  if caller is null then
    raise exception 'join_public_community requires an authenticated caller';
  end if;

  if not exists (select 1 from public.users where id = caller and email_verified_at is not null) then
    raise exception 'only a verified member can join a community';
  end if;

  select * into found from public.communities c where c.slug = p_slug;

  if found.id is null then
    return query select false, 'not_found';
    return;
  end if;

  if found.access_mode = 'invite_only' then
    return query select false, 'invite_only';
    return;
  end if;

  if found.access_mode = 'request' then
    return query select false, 'request_required';
    return;
  end if;

  if not exists (
    select 1 from public.memberships m where m.community_id = found.id and m.user_id = caller
  ) then
    insert into public.memberships (community_id, user_id, role, conduct_accepted_at)
    values (found.id, caller, 'member', (select u.conduct_accepted_at from public.users u where u.id = caller));
  end if;

  return query select true, 'joined';
end;
$$;

grant execute on function public.join_public_community(text) to authenticated;
