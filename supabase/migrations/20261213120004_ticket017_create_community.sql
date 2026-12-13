-- Ticket 017: create_community(), the only path from "five answers" to a
-- real community - same shape as every other P0a/P0b write (propose_event,
-- decide_approval, change_member_role...): security definer, every rule
-- re-checked inside, one transaction. There is deliberately no INSERT
-- policy on public.communities - this function is the only way a row
-- appears there.
--
-- In order: authenticated + verified caller, name length, slug format/
-- reserved/availability, palette keys, access mode, organizer invite count
-- (0..5), rules length, and a guard rail - at most 5 communities per
-- creator (counted by created_by). That cap is a decision, not a spec
-- requirement: nothing in the ticket or brief says how many communities
-- one member may start, and an unbounded number would turn this into a
-- cheap way to mint invite-only spaces; 5 is generous for a real organizer
-- while still being a real limit, documented here and in docs/STATUS.md.
--
-- On success: the community row, the creator's admin membership, one
-- unlimited-use/no-expiry member invite link, and p_organizer_invites
-- single-use/14-day-expiry organizer invite links - all four are written
-- in the same function call, so a half-created community (e.g. the admin
-- membership insert failing) is impossible.
create function public.create_community(
  p_name text,
  p_slug text,
  p_accent_key text,
  p_cover_key text,
  p_access_mode public.community_access_mode,
  p_rules text,
  p_organizer_invites integer default 0
)
returns table (
  community_id uuid,
  community_slug text,
  member_invite_code text,
  organizer_invite_codes text[]
)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  trimmed_name text := btrim(coalesce(p_name, ''));
  new_id uuid;
  member_code text;
  org_code text;
  org_codes text[] := '{}';
  existing_count integer;
  attempt integer;
  i integer;
begin
  if caller is null then
    raise exception 'create_community requires an authenticated caller';
  end if;

  if not exists (select 1 from public.users where id = caller and email_verified_at is not null) then
    raise exception 'only a verified member can create a community';
  end if;

  if char_length(trimmed_name) < 2 or char_length(trimmed_name) > 60 then
    raise exception 'name must be between 2 and 60 characters';
  end if;

  if p_slug is null or not public.is_valid_slug_format(p_slug) then
    raise exception 'slug does not match the required format';
  end if;

  if public.is_reserved_slug(p_slug) then
    raise exception 'slug is reserved';
  end if;

  if p_accent_key is null or p_accent_key not in ('sunset', 'ocean', 'forest', 'berry', 'citrus', 'dusk', 'mint', 'rose') then
    raise exception 'accent_key must be one of the curated palette keys';
  end if;

  if p_cover_key is null or p_cover_key not in ('sunset', 'ocean', 'forest', 'berry', 'citrus', 'dusk', 'mint', 'rose') then
    raise exception 'cover_key must be one of the curated palette keys';
  end if;

  if p_organizer_invites is null or p_organizer_invites < 0 or p_organizer_invites > 5 then
    raise exception 'organizer invite count must be between 0 and 5';
  end if;

  if p_rules is not null and char_length(p_rules) > 2000 then
    raise exception 'rules must be 2000 characters or fewer';
  end if;

  select count(*) into existing_count from public.communities where created_by = caller;
  if existing_count >= 5 then
    raise exception 'a member can create at most 5 communities';
  end if;

  begin
    insert into public.communities (slug, name, access_mode, accent_key, cover_key, rules, created_by)
    values (p_slug, trimmed_name, p_access_mode, p_accent_key, p_cover_key, p_rules, caller)
    returning id into new_id;
  exception when unique_violation then
    raise exception 'slug_taken';
  end;

  insert into public.memberships (community_id, user_id, role, conduct_accepted_at)
  values (new_id, caller, 'admin', (select u.conduct_accepted_at from public.users u where u.id = caller));

  attempt := 0;
  loop
    member_code := public.generate_invite_code();
    begin
      insert into public.invites (community_id, created_by, code, role) values (new_id, caller, member_code, 'member');
      exit;
    exception when unique_violation then
      attempt := attempt + 1;
      if attempt >= 5 then
        raise exception 'could not generate a unique invite code, try again';
      end if;
    end;
  end loop;

  for i in 1 .. p_organizer_invites loop
    attempt := 0;
    loop
      org_code := public.generate_invite_code();
      begin
        insert into public.invites (community_id, created_by, code, role, max_uses, expires_at)
        values (new_id, caller, org_code, 'organizer', 1, now() + interval '14 days');
        exit;
      exception when unique_violation then
        attempt := attempt + 1;
        if attempt >= 5 then
          raise exception 'could not generate a unique invite code, try again';
        end if;
      end;
    end loop;
    org_codes := array_append(org_codes, org_code);
  end loop;

  return query select new_id, p_slug, member_code, org_codes;
end;
$$;

grant execute on function public.create_community(
  text, text, text, text, public.community_access_mode, text, integer
) to authenticated;

-- The one other way an organizer invite can be minted, for a community
-- that already exists (create_community() only covers "first organizers"
-- at creation time) - admin only, same single-use/14-day shape.
create function public.create_organizer_invite(p_community_id uuid)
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
    raise exception 'create_organizer_invite requires an authenticated caller';
  end if;

  if not public.is_community_admin(p_community_id, caller) then
    raise exception 'only an admin can create an organizer invite';
  end if;

  loop
    new_code := public.generate_invite_code();
    begin
      insert into public.invites (community_id, created_by, code, role, max_uses, expires_at)
      values (p_community_id, caller, new_code, 'organizer', 1, now() + interval '14 days')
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

grant execute on function public.create_organizer_invite(uuid) to authenticated;
