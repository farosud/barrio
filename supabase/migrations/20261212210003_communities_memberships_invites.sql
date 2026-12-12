-- Ticket 002: communities, memberships and invites.
-- Faro itself is seeded in ticket 005; this migration only adds the schema.

create table public.communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  time_zone text not null default 'America/Argentina/Mendoza',
  locale text not null default 'es-AR',
  invite_only boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role public.member_role not null default 'member',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (community_id, user_id)
);

create index memberships_user_id_idx on public.memberships (user_id);
create index memberships_community_id_idx on public.memberships (community_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  created_by uuid not null references public.users (id),
  code text not null unique,
  max_uses integer,
  use_count integer not null default 0,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint invites_max_uses_check check (max_uses is null or max_uses > 0)
);

create index invites_community_id_idx on public.invites (community_id);

-- True when `target_user_id` has a membership row in `target_community_id`.
-- security definer so this runs with the table owner's privileges and does
-- not re-trigger RLS on `memberships` - used by the memberships table's own
-- select policy (a raw self-join there would recurse) and by every other
-- policy that needs a community-membership check.
create function public.is_member_of(target_community_id uuid, target_user_id uuid)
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
  );
$$;

-- True when `target_user_id` is an organizer or admin of `target_community_id`.
create function public.is_organizer_or_admin(target_community_id uuid, target_user_id uuid)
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
  );
$$;

-- True when `user_id` and `other_user_id` belong to at least one common community.
create function public.shares_community_with(user_id uuid, other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships m1
    join public.memberships m2 on m2.community_id = m1.community_id
    where m1.user_id = shares_community_with.user_id
      and m2.user_id = shares_community_with.other_user_id
  );
$$;

-- True when `blocker_id` has blocked `blocked_id`, in either direction.
-- Defined here (ahead of the blocks table) so other policies can reference
-- it; the body is replaced once public.blocks exists.
create function public.has_block_between(user_id uuid, other_user_id uuid)
returns boolean
language sql
stable
as $$
  select false;
$$;
