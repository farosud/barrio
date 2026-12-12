-- Ticket 002: post-event feedback, reports, blocks and notifications.

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  rating integer not null,
  comment text,
  created_at timestamptz not null default now(),
  unique (event_id, user_id),
  constraint feedback_rating_range check (rating between 1 and 5)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.users (id),
  target_type text not null,
  target_id uuid not null,
  reason text not null,
  details text,
  created_at timestamptz not null default now(),
  constraint reports_target_type_check check (target_type in ('event', 'user', 'feedback'))
);

create index reports_reporter_id_idx on public.reports (reporter_id);

create table public.blocks (
  blocker_id uuid not null references public.users (id) on delete cascade,
  blocked_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);

create index blocks_blocked_id_idx on public.blocks (blocked_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_id_idx on public.notifications (user_id);

-- Replace the always-false stub from 20261212210003 now that public.blocks exists.
create or replace function public.has_block_between(user_id uuid, other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = has_block_between.user_id and b.blocked_id = has_block_between.other_user_id)
       or (b.blocker_id = has_block_between.other_user_id and b.blocked_id = has_block_between.user_id)
  );
$$;
