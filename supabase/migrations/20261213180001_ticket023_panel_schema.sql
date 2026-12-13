-- Ticket 023: organizer and admin panels - schema.
--
-- 1. memberships.suspended_until: a suspension is a timestamp. While it is
--    in the future the member is treated as outside the community by every
--    RLS policy and SQL function that goes through is_member_of(),
--    is_organizer_or_admin() and manages_event() - all three are re-created
--    below to honour it, so there is no second place that has to remember.
-- 2. panel_audit_log: who did what, when and why for every panel write that
--    is not already in role_changes (ticket 005): report status changes,
--    suspensions, removals, reinstatements and community settings edits
--    (with a before/after diff). Rows about a report that concerns an
--    organizer or admin are admin_only.
-- 3. community_removals: a removed member cannot get back in with an old
--    invite link; only an admin reinstating them clears it. Enforced by a
--    trigger on memberships, so redeem_invite(), join_public_community()
--    and ticket 019's approval path are all covered without being touched.
-- 4. reports: resolution fields, and a trigger that makes community_id
--    trustworthy (it used to be whatever the reporter's client sent).

alter table public.memberships add column suspended_until timestamptz;

create table public.community_removals (
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  removed_by uuid not null references public.users (id),
  reason text not null,
  created_at timestamptz not null default now(),
  primary key (community_id, user_id)
);

alter table public.community_removals enable row level security;

create policy "community_removals read by admins"
  on public.community_removals for select
  to authenticated
  using (public.is_community_admin(community_removals.community_id, auth.uid()));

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
  );
$$;

-- Same function as ticket 002's, plus: a suspended member, or one who was
-- removed from the community, no longer manages anything there (their plans
-- stay, the organizers still manage them). Deliberately a deny-list, not
-- "must be a member": ticket 002's co-host and host rows never required a
-- membership row and nothing else changes for them.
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

-- A suspended member cannot read their own membership through the
-- "within own communities" policy (it goes through is_member_of), so the
-- app asks this instead to explain why the community disappeared.
create or replace function public.get_my_suspensions()
returns table (community_id uuid, community_slug text, community_name text, suspended_until timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select m.community_id, c.slug, c.name, m.suspended_until
  from public.memberships m
  join public.communities c on c.id = m.community_id
  where m.user_id = auth.uid()
    and m.suspended_until is not null
    and m.suspended_until > now();
$$;

revoke execute on function public.get_my_suspensions() from public, anon;
grant execute on function public.get_my_suspensions() to authenticated;

create table public.panel_audit_log (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  actor_id uuid not null references public.users (id),
  action text not null check (action in (
    'report_status', 'member_suspend', 'member_unsuspend', 'member_remove', 'member_reinstate', 'settings_update'
  )),
  target_user_id uuid references public.users (id),
  target_id uuid,
  reason text,
  details jsonb not null default '{}'::jsonb,
  admin_only boolean not null default false,
  created_at timestamptz not null default now()
);

create index panel_audit_log_community_idx on public.panel_audit_log (community_id, created_at desc);

alter table public.panel_audit_log enable row level security;

-- Organizers and admins read the log of their own community; entries about
-- a report that concerns an organizer or admin are for admins only. No
-- write policies: only the security definer functions insert.
create policy "panel_audit_log read by organizers and admins"
  on public.panel_audit_log for select
  to authenticated
  using (
    public.is_organizer_or_admin(panel_audit_log.community_id, auth.uid())
    and (not panel_audit_log.admin_only or public.is_community_admin(panel_audit_log.community_id, auth.uid()))
  );

create function public.block_removed_member_rejoin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.community_removals r
    where r.community_id = new.community_id and r.user_id = new.user_id
  ) then
    raise exception 'esta persona fue removida de esta comunidad';
  end if;
  return new;
end;
$$;

create trigger memberships_block_removed_rejoin
  before insert on public.memberships
  for each row execute function public.block_removed_member_rejoin();

alter table public.reports
  add column resolution_note text,
  add column resolved_by uuid references public.users (id),
  add column resolved_at timestamptz;

-- community_id decides which organizers see a report, so it cannot be a
-- value the reporter's client picked. Event reports take the event's own
-- community. Person reports keep the given community only when the reporter
-- and the target are both in it; otherwise the oldest community the two
-- share. Anything else is left null (nobody's queue - it stays visible to
-- the reporter in "mis reportes").
create function public.reports_resolve_community()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.target_type = 'event' then
    select e.community_id into new.community_id from public.events e where e.id = new.target_id;
  elsif new.target_type = 'user' then
    if new.community_id is not null and not (
      exists (select 1 from public.memberships m where m.community_id = new.community_id and m.user_id = new.reporter_id)
      and exists (select 1 from public.memberships m where m.community_id = new.community_id and m.user_id = new.target_id)
    ) then
      new.community_id := null;
    end if;
    if new.community_id is null then
      select m1.community_id into new.community_id
      from public.memberships m1
      join public.memberships m2 on m2.community_id = m1.community_id
      where m1.user_id = new.reporter_id and m2.user_id = new.target_id
      order by m1.created_at
      limit 1;
    end if;
  elsif new.community_id is not null and not exists (
    select 1 from public.memberships m where m.community_id = new.community_id and m.user_id = new.reporter_id
  ) then
    new.community_id := null;
  end if;
  return new;
end;
$$;

create trigger reports_resolve_community_trg
  before insert on public.reports
  for each row execute function public.reports_resolve_community();

-- Backfill the event reports ticket 006 and 010 filed without one.
update public.reports r
  set community_id = e.community_id
  from public.events e
  where r.target_type = 'event' and r.target_id = e.id and r.community_id is distinct from e.community_id;
