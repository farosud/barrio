-- Ticket 002: approvals and RSVPs.

create table public.approvals (
  event_id uuid primary key references public.events (id) on delete cascade,
  status public.approval_status not null default 'not_required',
  decided_by uuid references public.users (id),
  decided_at timestamptz,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  status public.rsvp_status not null default 'going',
  -- Null unless status = 'waitlist'; lower is earlier.
  waitlist_position integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, user_id)
);

create index rsvps_event_id_idx on public.rsvps (event_id);
create index rsvps_user_id_idx on public.rsvps (user_id);

-- True when `user_id` has an active "going" RSVP for `event_id`. Used by the
-- event_online_links RLS policy and mirrored by lib/policy for app-layer checks.
create function public.is_going_to_event(event_id uuid, user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.rsvps r
    where r.event_id = is_going_to_event.event_id
      and r.user_id = is_going_to_event.user_id
      and r.status = 'going'
  );
$$;

-- True when `user_id` hosts, co-hosts, or organizes/admins the community that
-- `event_id` belongs to - the people allowed to read its online link
-- regardless of their own RSVP.
create function public.manages_event(event_id uuid, user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.events e
    where e.id = manages_event.event_id
      and e.host_id = manages_event.user_id
  )
  or exists (
    select 1 from public.event_cohosts ec
    where ec.event_id = manages_event.event_id
      and ec.user_id = manages_event.user_id
  )
  or exists (
    select 1 from public.events e
    join public.memberships m
      on m.community_id = e.community_id and m.user_id = manages_event.user_id
    where e.id = manages_event.event_id
      and m.role in ('organizer', 'admin')
  );
$$;
