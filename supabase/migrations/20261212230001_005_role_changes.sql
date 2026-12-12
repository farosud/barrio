-- Ticket 005: role changes.
--
-- Roles are the fixed P0a set (public.member_role): member, trusted_host,
-- organizer, admin - no per-community custom roles (AGENTS.md). Organizers
-- and admins manage roles below admin; only an admin can grant or change
-- the admin role itself. This mirrors lib/policy/matrix.ts's
-- canManageRole() exactly (that TS function is spec 3.5 and is not
-- changed by this ticket) so the two stay in lockstep - see
-- lib/policy/role-change.test.ts and supabase/tests/role_changes_test.sql.

create function public.can_manage_role(actor_role public.member_role, target_role public.member_role)
returns boolean
language sql
immutable
as $$
  select case
    when actor_role = 'admin' then true
    when actor_role = 'organizer' then target_role <> 'admin'
    else false
  end;
$$;

-- True when `target_user_id` is currently the only admin of
-- `target_community_id`. Pulled out of change_member_role() as its own
-- function so the last-admin rule is independently testable - note that,
-- given the other two rules change_member_role() already enforces (nobody
-- changes their own role, and an organizer can never touch an admin's
-- role), this branch can't currently be reached through that function: the
-- only caller who can target an admin is another admin, and a different
-- admin existing at all means at least two admins, so the count this
-- checks is never 1 at that point. It stays as a direct safeguard in
-- change_member_role() in case either of those other rules ever changes.
create function public.is_last_admin(target_community_id uuid, target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (
      select 1 from public.memberships m
      where m.community_id = is_last_admin.target_community_id
        and m.user_id = is_last_admin.target_user_id
        and m.role = 'admin'
    )
    and (
      select count(*) from public.memberships m
      where m.community_id = is_last_admin.target_community_id
        and m.role = 'admin'
    ) <= 1;
$$;

-- Every role change, who made it and why. Readable by organizers/admins of
-- that community; never writable directly - change_member_role() below is
-- the only path in (security definer, running as the table owner).
create table public.role_changes (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  target_user_id uuid not null references public.users (id),
  actor_user_id uuid not null references public.users (id),
  old_role public.member_role not null,
  new_role public.member_role not null,
  reason text not null,
  created_at timestamptz not null default now(),
  constraint role_changes_reason_not_blank check (btrim(reason) <> '')
);

create index role_changes_community_id_idx on public.role_changes (community_id);
create index role_changes_target_user_id_idx on public.role_changes (target_user_id);

alter table public.role_changes enable row level security;

create policy "role_changes read by organizers and admins"
  on public.role_changes for select
  to authenticated
  using (public.is_organizer_or_admin(role_changes.community_id, auth.uid()));

-- Changes a member's role, enforcing every rule from ticket 005 / Emi:
--   - only an organizer or admin of the community may call this;
--   - they can only manage roles below admin (can_manage_role, same rule
--     as lib/policy/matrix.ts's canManageRole - organizers cannot touch an
--     admin's role in either direction, and cannot promote anyone to
--     admin; only an admin can);
--   - nobody can change their own role;
--   - the last admin of a community cannot be demoted;
--   - a non-empty reason is required and is logged with every change.
create function public.change_member_role(
  p_community_id uuid,
  p_target_user_id uuid,
  p_new_role public.member_role,
  p_reason text
)
returns public.memberships
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  caller_role public.member_role;
  target_row public.memberships;
  result_row public.memberships;
begin
  if caller is null then
    raise exception 'change_member_role requires an authenticated caller';
  end if;

  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'a reason is required to change a member role';
  end if;

  if p_target_user_id = caller then
    raise exception 'cannot change your own role';
  end if;

  select role into caller_role
    from public.memberships
    where community_id = p_community_id and user_id = caller;

  if caller_role is null or caller_role not in ('organizer', 'admin') then
    raise exception 'only organizers and admins can change roles';
  end if;

  select * into target_row
    from public.memberships
    where community_id = p_community_id and user_id = p_target_user_id
    for update;

  if target_row.id is null then
    raise exception 'target member not found in this community';
  end if;

  if not public.can_manage_role(caller_role, target_row.role) then
    raise exception 'not allowed to change a member with this role';
  end if;

  if not public.can_manage_role(caller_role, p_new_role) then
    raise exception 'not allowed to set this role';
  end if;

  if target_row.role = 'admin' and p_new_role <> 'admin'
     and public.is_last_admin(p_community_id, p_target_user_id) then
    raise exception 'cannot demote the last admin of a community';
  end if;

  update public.memberships
    set role = p_new_role, updated_at = now()
    where id = target_row.id
    returning * into result_row;

  insert into public.role_changes (community_id, target_user_id, actor_user_id, old_role, new_role, reason)
    values (p_community_id, p_target_user_id, caller, target_row.role, p_new_role, btrim(p_reason));

  return result_row;
end;
$$;

grant execute on function public.change_member_role(uuid, uuid, public.member_role, text) to authenticated;
