-- Ticket 016: code of conduct acceptance.
--
-- Two places record acceptance, same split as email verification/the age
-- gate (ticket 003):
--   - users.conduct_accepted_at/conduct_version: the member-level record,
--     set at sign-up from the signUp() call's own user metadata (same
--     pattern as is_adult_confirmed - a member who did not check the box
--     never reaches a successful signUp() call, enforced in
--     lib/auth/actions.ts, so this is an audit record, not the
--     enforcement point itself) by create-or-replacing
--     handle_new_auth_user() (not editing 20261212221810's version).
--   - memberships.conduct_accepted_at: "joining a community records
--     acceptance for that community" (ticket 016 scope). Reusing the
--     existing row rather than a separate conduct_acceptances table -
--     there is exactly one code of conduct, not one per community, so a
--     member who already accepted it never needs to accept it again, just
--     to have that fact carried onto every membership row they get (a new
--     one from redeem_invite(), or a backfill for existing rows below).
--
-- CONDUCT_VERSION ('2026-12-13') is mirrored in lib/policy/account.ts -
-- keep both in sync, same cross-referencing-comment pattern ticket 012's
-- scout_weekly_invite_cap() uses.
alter table public.users
  add column conduct_accepted_at timestamptz,
  add column conduct_version text;

alter table public.memberships
  add column conduct_accepted_at timestamptz;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  conduct_accepted boolean := coalesce((new.raw_user_meta_data ->> 'conduct_accepted')::boolean, false);
begin
  insert into public.users (id, is_adult_confirmed, conduct_accepted_at, conduct_version)
    values (
      new.id,
      coalesce((new.raw_user_meta_data ->> 'is_adult_confirmed')::boolean, false),
      case when conduct_accepted then now() else null end,
      case when conduct_accepted then new.raw_user_meta_data ->> 'conduct_version' else null end
    );
  insert into public.profiles (user_id) values (new.id);
  insert into public.profile_private (user_id) values (new.id);
  insert into public.preferences (user_id) values (new.id);
  return new;
end;
$$;

-- create or replace, not an edit to 20261212221812's version - same shape,
-- plus stamping the new membership row's conduct_accepted_at from the
-- caller's own users.conduct_accepted_at (redeem_invite() only runs for an
-- authenticated caller who, for every sign-up since this ticket, already
-- accepted the conduct at sign-up; an existing member who accepted later
-- via accept_conduct() also has it set by the time they redeem a second
-- invite). Null stays null rather than defaulting to now() here - a
-- caller who has genuinely never accepted should not silently appear to
-- have accepted by joining a community; app/onboarding and app/page.tsx's
-- own gate catches that case before redeem_invite is ever called for a
-- brand new sign-up, and the retroactive accept_conduct() backfill below
-- catches every existing membership for a pre-existing member.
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
  caller_conduct_accepted_at timestamptz;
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
    select u.conduct_accepted_at into caller_conduct_accepted_at from public.users u where u.id = caller;
    insert into public.memberships (community_id, user_id, role, conduct_accepted_at)
      values (found.community_id, caller, 'member', caller_conduct_accepted_at);
    update public.invites set use_count = use_count + 1 where id = found.id;
  end if;

  return query
    select true, null::public.invite_preview_reason, c.id, c.name, c.slug
    from public.communities c where c.id = found.community_id;
end;
$$;

grant execute on function public.redeem_invite(text) to authenticated;

-- The retroactive path for a member who joined before this ticket (every
-- seeded dummy account, and anyone who signed up before the sign-up
-- checkbox existed): app/onboarding and app/page.tsx redirect such a
-- member to /conducta on their next visit; accepting there calls this.
-- Stamps the member-level record and backfills every membership row that
-- doesn't have one yet, so a member who joined Faro before this ticket
-- doesn't have to "join" it again to be covered.
create function public.accept_conduct(p_version text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'accept_conduct requires an authenticated caller';
  end if;

  update public.users
    set conduct_accepted_at = now(), conduct_version = p_version
    where id = caller;

  update public.memberships
    set conduct_accepted_at = now()
    where user_id = caller and conduct_accepted_at is null;
end;
$$;

grant execute on function public.accept_conduct(text) to authenticated;
