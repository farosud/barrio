-- Platform admin (spec 3.22), kept intentionally small per the ticket:
-- a staff table nobody can write to over the API, an audit log every staff
-- action must write to with a required reason, and platform-wide
-- suspension flags on users and communities that the existing RLS-based
-- gating (is_member_of/is_organizer_or_admin/manages_event, ticket 023)
-- is extended to honour - see docs/tickets/p0g-11-platform-admin.md for
-- the design write-up and how to grant staff access.

-- Staff are added by direct SQL only (see the ticket file) - there is
-- deliberately no INSERT/UPDATE/DELETE policy on this table at all, so no
-- API call or Server Action can ever make someone staff.
create table public.platform_staff (
  user_id uuid primary key references public.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.platform_staff enable row level security;

-- True when target_user_id is currently platform staff. Security definer
-- so it can run inside this table's own RLS policy (which would otherwise
-- recurse) and inside every other function/policy below - same pattern as
-- is_member_of (ticket 002). Granted to authenticated for the same reason
-- is_member_of is: a policy's USING clause needs the calling role to have
-- EXECUTE on the function it calls, even though the function itself never
-- trusts anything the client sent.
create function public.is_platform_staff(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_staff s
    where s.user_id = is_platform_staff.target_user_id
  );
$$;

revoke execute on function public.is_platform_staff(uuid) from public, anon;
grant execute on function public.is_platform_staff(uuid) to authenticated;

-- "Only staff themselves can read it": any current staff member can read
-- the whole (small) roster - there is no per-row ownership here, every row
-- is a staff member reading a table of staff members.
create policy "platform_staff read by staff"
  on public.platform_staff for select
  to authenticated
  using (public.is_platform_staff(auth.uid()));

-- Every staff action writes here with a non-empty reason - spec 3.22's
-- "every back office write has an audit entry with actor, reason and diff".
-- No insert/update/delete policy: only the SECURITY DEFINER functions
-- below write to it (they run as the table owner, bypassing RLS).
create table public.platform_staff_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.users (id),
  action text not null check (action in (
    'suspend_user', 'unsuspend_user', 'suspend_community', 'unsuspend_community'
  )),
  target_user_id uuid references public.users (id),
  target_community_id uuid references public.communities (id),
  reason text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint platform_staff_audit_log_reason_not_blank check (btrim(reason) <> '')
);

create index platform_staff_audit_log_actor_idx on public.platform_staff_audit_log (actor_id, created_at desc);

alter table public.platform_staff_audit_log enable row level security;

create policy "platform_staff_audit_log read by staff"
  on public.platform_staff_audit_log for select
  to authenticated
  using (public.is_platform_staff(auth.uid()));

-- Platform-wide user suspension (distinct from a per-community
-- memberships.suspended_until, ticket 023): a signed-in request from a
-- platform-suspended user is blocked via is_member_of/is_organizer_or_admin/
-- manages_event below, and app/page.tsx shows "tu cuenta está suspendida"
-- immediately - see the ticket file for why this, not blocking sign-in
-- itself, is the chosen mechanism.
alter table public.users add column platform_suspended_at timestamptz;

-- A suspended community is hidden from everyone except platform staff and
-- its own admins (who see a clear "comunidad suspendida" screen instead of
-- the usual content) - lib/events/require-community-member.ts and the
-- get_community_landing/join_public_community/request_to_join patches
-- below.
alter table public.communities add column suspended_at timestamptz;

-- Re-created to also deny a platform-suspended user, on top of ticket 023's
-- existing per-community suspended_until check. Otherwise unchanged.
create or replace function public.is_member_of(target_community_id uuid, target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.community_id = is_member_of.target_community_id
      and m.user_id = is_member_of.target_user_id
      and (m.suspended_until is null or m.suspended_until <= now())
      and not exists (
        select 1 from public.users u
        where u.id = is_member_of.target_user_id and u.platform_suspended_at is not null
      )
  );
$$;

create or replace function public.is_organizer_or_admin(target_community_id uuid, target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.community_id = is_organizer_or_admin.target_community_id
      and m.user_id = is_organizer_or_admin.target_user_id
      and m.role in ('organizer', 'admin')
      and (m.suspended_until is null or m.suspended_until <= now())
      and not exists (
        select 1 from public.users u
        where u.id = is_organizer_or_admin.target_user_id and u.platform_suspended_at is not null
      )
  );
$$;

create or replace function public.manages_event(event_id uuid, user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.events e
    where e.id = manages_event.event_id
      and not exists (
        select 1 from public.memberships m
        where m.community_id = e.community_id and m.user_id = manages_event.user_id
          and m.suspended_until is not null and m.suspended_until > now()
      )
      and not exists (
        select 1 from public.community_removals cr
        where cr.community_id = e.community_id and cr.user_id = manages_event.user_id
      )
      and not exists (
        select 1 from public.users u
        where u.id = manages_event.user_id and u.platform_suspended_at is not null
      )
      and (
        e.host_id = manages_event.user_id
        or exists (
          select 1 from public.event_cohosts ec
          where ec.event_id = e.id and ec.user_id = manages_event.user_id
        )
        or public.is_organizer_or_admin(e.community_id, manages_event.user_id)
      )
  );
$$;

-- Hide a suspended community from the join landing (same "no row leaked" shape
-- as the existing invite_only branch) unless the caller is already a member
-- (so an admin who gets redirected to this flow by mistake isn't told "not
-- found" either - the dedicated /c/[slug]/suspendida screen handles that case).
create or replace function public.get_community_landing(p_slug text)
returns table (
  community_id uuid,
  name text,
  slug text,
  access_mode text,
  accent_key text,
  cover_key text,
  rules text,
  join_question text,
  is_member boolean,
  request_status text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id,
    c.name,
    c.slug,
    c.access_mode::text,
    c.accent_key,
    c.cover_key,
    c.rules,
    c.join_question,
    public.is_member_of(c.id, auth.uid()),
    (
      select r.status::text from public.join_requests r
      where r.community_id = c.id and r.user_id = auth.uid()
      order by r.created_at desc
      limit 1
    )
  from public.communities c
  where auth.uid() is not null
    and c.slug = p_slug
    and (c.access_mode <> 'invite_only' or public.is_member_of(c.id, auth.uid()))
    and (c.suspended_at is null or public.is_member_of(c.id, auth.uid()));
$$;

grant execute on function public.get_community_landing(text) to authenticated;

create or replace function public.join_public_community(p_slug text)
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

  if found.suspended_at is not null then
    return query select false, 'suspended';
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

create or replace function public.request_to_join(p_slug text, p_answer text default null, p_note text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  found public.communities;
  clean_answer text := nullif(btrim(coalesce(p_answer, '')), '');
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if caller is null then
    raise exception 'request_to_join requires an authenticated caller';
  end if;

  if not exists (select 1 from public.users where id = caller and email_verified_at is not null) then
    raise exception 'only a verified member can ask to join a community';
  end if;

  if char_length(coalesce(clean_answer, '')) > 500 or char_length(coalesce(clean_note, '')) > 500 then
    raise exception 'answer_too_long';
  end if;

  select * into found from public.communities c where c.slug = p_slug;
  if found.id is null then
    return 'not_found';
  end if;

  if found.suspended_at is not null then
    return 'not_found';
  end if;

  if public.is_member_of(found.id, caller) then
    return 'already_member';
  end if;

  if found.access_mode = 'invite_only' then
    return 'not_found';
  end if;

  if found.access_mode = 'public' then
    return 'not_accepting';
  end if;

  if exists (
    select 1 from public.join_requests r
    where r.community_id = found.id and r.user_id = caller and r.status = 'pending'
  ) then
    return 'already_pending';
  end if;

  -- A declined request can be sent again after 7 days.
  if exists (
    select 1 from public.join_requests r
    where r.community_id = found.id and r.user_id = caller and r.status = 'declined'
      and r.decided_at > now() - interval '7 days'
  ) then
    return 'cooldown';
  end if;

  if (select count(*) from public.join_requests r where r.user_id = caller and r.status = 'pending') >= 10 then
    return 'too_many_pending';
  end if;

  begin
    insert into public.join_requests (community_id, user_id, answer, note)
    values (found.id, caller, clean_answer, clean_note);
  exception when unique_violation then
    return 'already_pending';
  end;

  return 'requested';
end;
$$;

grant execute on function public.request_to_join(text, text, text) to authenticated;
