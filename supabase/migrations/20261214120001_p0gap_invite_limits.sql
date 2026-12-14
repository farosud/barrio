-- P0 gap: invite limits per month (spec 3.5 "full action matrix", row
-- "invite people"). member: 5 joins/calendar month through their own
-- links; trusted_host: 20; organizer and admin: unlimited.
--
-- Counted: *people who actually join* (new memberships), not links
-- created - a single link can be reused up to max_uses times, so the cap
-- has to look at distinct memberships, not invites. The calendar month
-- boundary is the *community's own* time zone (communities.time_zone,
-- already used for this purpose - see docs/tickets/qa-01-community-time-
-- zone.md), not UTC and not the server's zone: a join at 23:30 local on
-- the last day of the month counts in that month even though it is
-- already the next day (and so possibly the next month) in UTC.
--
-- A per-community toggle (invite_limits_enabled, default true) can turn
-- enforcement off entirely; Faro is exempted in supabase/seed.sql.

-- Which invite (and so which inviter) produced a membership. Nullable:
-- join_public_community() (ticket 017, access_mode = 'public', no invite
-- code involved) always leaves this null, and a null-via join is never
-- subject to the cap below - there is no inviter to cap.
alter table public.memberships
  add column joined_via_invite_id uuid references public.invites (id) on delete set null;

create index memberships_joined_via_invite_id_idx on public.memberships (joined_via_invite_id);

alter table public.communities
  add column invite_limits_enabled boolean not null default true;

-- A new reason get_invite_preview()/redeem_invite() can report. Its own
-- migration file, like 20261213200001: a freshly added enum value cannot
-- be used by a statement that runs later in the *same* transaction, and
-- `supabase db reset`/`migration up` runs each file as one transaction.
-- This file only *defines* functions that mention it (never executes one
-- in the same transaction), which is safe - the restriction is on using
-- the value in a query, not on referring to it inside a function body
-- that is not itself invoked here.
alter type public.invite_preview_reason add value if not exists 'inviter_capped';

-- Pure lookup: the monthly cap by role, null = unlimited. Mirrors
-- lib/policy/invites.ts's monthlyInviteLimit() - SQL has no access to the
-- TS module, so the matrix (spec 3.5) is kept in both places by hand.
create function public.monthly_invite_limit(p_role public.member_role)
returns integer
language sql
immutable
set search_path = public
as $$
  select case p_role
    when 'member' then 5
    when 'trusted_host' then 20
    else null
  end;
$$;

-- Distinct people who joined `p_community_id` through any invite created
-- by `p_inviter_id`, in the calendar month containing `p_at`, read in the
-- community's own time zone. Internal helper for redeem_invite() and
-- get_monthly_invite_quota() - it does no permission check of its own, so
-- it is not itself exposed to anon or authenticated.
create function public.count_monthly_invite_joins(p_community_id uuid, p_inviter_id uuid, p_at timestamptz)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  tz text;
  joins integer;
begin
  select c.time_zone into tz from public.communities c where c.id = p_community_id;
  if tz is null then
    return 0;
  end if;

  select count(*) into joins
  from public.memberships m
  join public.invites i on i.id = m.joined_via_invite_id
  where m.community_id = p_community_id
    and i.created_by = p_inviter_id
    and date_trunc('month', m.created_at at time zone tz) = date_trunc('month', p_at at time zone tz);

  return joins;
end;
$$;

revoke execute on function public.count_monthly_invite_joins(uuid, uuid, timestamptz) from public, anon, authenticated;

-- The signed-in member's own quota in `p_community_id` for the invites
-- page ("te quedan N invitaciones este mes"). null monthly_limit/remaining
-- means unlimited (organizer, admin, or the community turned the toggle
-- off). Never reveals anyone else's quota - raises if the caller isn't a
-- member.
create function public.get_monthly_invite_quota(p_community_id uuid)
returns table (
  enabled boolean,
  monthly_limit integer,
  used integer,
  remaining integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  caller_role public.member_role;
  limits_on boolean;
  cap integer;
  used_count integer;
begin
  if caller is null then
    raise exception 'get_monthly_invite_quota requires an authenticated caller';
  end if;

  select m.role into caller_role from public.memberships m
    where m.community_id = p_community_id and m.user_id = caller;
  if caller_role is null then
    raise exception 'not a member of this community';
  end if;

  select c.invite_limits_enabled into limits_on from public.communities c where c.id = p_community_id;
  limits_on := coalesce(limits_on, true);
  cap := public.monthly_invite_limit(caller_role);
  used_count := public.count_monthly_invite_joins(p_community_id, caller, now());

  if not limits_on or cap is null then
    return query select limits_on, null::integer, used_count, null::integer;
    return;
  end if;

  return query select limits_on, cap, used_count, greatest(cap - used_count, 0);
end;
$$;

revoke execute on function public.get_monthly_invite_quota(uuid) from public, anon;
grant execute on function public.get_monthly_invite_quota(uuid) to authenticated;

-- Admin-only switch for the per-community toggle, same shape and audit
-- trail as ticket 026's set_trusted_host_promotion().
create function public.set_invite_limits_enabled(p_community_id uuid, p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  before_value boolean;
begin
  if caller is null or not public.is_community_admin(p_community_id, caller) then
    raise exception 'solo un admin puede cambiar los ajustes';
  end if;

  select c.invite_limits_enabled into before_value from public.communities c where c.id = p_community_id for update;
  if before_value is null then
    raise exception 'comunidad no encontrada';
  end if;
  if before_value = p_enabled then
    return p_enabled;
  end if;

  update public.communities set invite_limits_enabled = p_enabled where id = p_community_id;
  insert into public.panel_audit_log (community_id, actor_id, action, details)
    values (p_community_id, caller, 'settings_update',
            jsonb_build_object('before', jsonb_build_object('invite_limits_enabled', before_value),
                               'after', jsonb_build_object('invite_limits_enabled', p_enabled)));
  return p_enabled;
end;
$$;

revoke execute on function public.set_invite_limits_enabled(uuid, boolean) from public, anon;
grant execute on function public.set_invite_limits_enabled(uuid, boolean) to authenticated;

-- redeem_invite(), rebuilt on top of its ticket 018 version
-- (20261213200003): same signature and every existing behaviour
-- (not_found/revoked/expired/maxed_out/wave checks, idempotent
-- re-redemption, use_count bump, wave tagging), plus:
--   - a new membership row now records which invite produced it
--     (joined_via_invite_id), so it can be attributed back to its inviter;
--   - if the community has invite_limits_enabled and the invite's own
--     creator is at or over their monthly cap (by role - see
--     monthly_invite_limit()), the join is refused with the new
--     'inviter_capped' reason *before* any membership is created. This
--     only runs when the caller is not already a member - re-redeeming an
--     existing membership is still a no-op, never capped, and never
--     counted.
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
  limits_on boolean;
  inviter_role public.member_role;
  inviter_cap integer;
  inviter_used integer;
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
    select c.invite_limits_enabled into limits_on from public.communities c where c.id = found.community_id;
    if coalesce(limits_on, true) then
      select m.role into inviter_role from public.memberships m
        where m.community_id = found.community_id and m.user_id = found.created_by;
      inviter_cap := public.monthly_invite_limit(coalesce(inviter_role, 'member'::public.member_role));
      if inviter_cap is not null then
        inviter_used := public.count_monthly_invite_joins(found.community_id, found.created_by, now());
        if inviter_used >= inviter_cap then
          return query
            select false, 'inviter_capped'::public.invite_preview_reason, c.id, c.name, c.slug
            from public.communities c where c.id = found.community_id;
          return;
        end if;
      end if;
    end if;

    granted_role := case
      when found.role = 'organizer' and public.is_community_admin(found.community_id, found.created_by) then 'organizer'::public.member_role
      else 'member'::public.member_role
    end;

    insert into public.memberships (community_id, user_id, role, conduct_accepted_at, joined_via_invite_id)
      values (found.community_id, caller, granted_role, (select u.conduct_accepted_at from public.users u where u.id = caller), found.id);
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
