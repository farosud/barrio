-- Ticket 002: events, and the tables that keep RSVP-gated and scout data
-- out of the main row so RLS can protect them independently.
--
-- `online_url` is deliberately not a column on `events`: it lives in
-- `event_online_links`, a separate table whose own RLS policy (see
-- 20261212210007_rls_policies.sql) only lets it be read by the host, a
-- co-host, a community organizer/admin, or a member whose RSVP is "going".
-- Everyone else - including the read-only MCP server - selects from
-- `events` and never sees the link, by construction rather than by
-- filtering it out in application code.

create type public.event_status as enum ('pending_approval', 'published', 'rejected', 'cancelled');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  host_id uuid not null references public.users (id),
  type public.event_type not null,
  title text not null,
  description text,
  cover_url text,
  location_type public.location_type not null default 'in_person',
  -- Exact address; hidden from members who have not RSVP'd (app/service layer).
  address text,
  zone text,
  start_at timestamptz not null,
  end_at timestamptz,
  max_people integer not null,
  audience public.event_audience not null default 'everyone',
  tags text[] not null default '{}',
  status public.event_status not null default 'pending_approval',
  -- "repeat weekly": occurrences are separate rows sharing a repeat_group_id.
  repeat_weekly boolean not null default false,
  repeat_group_id uuid,
  source_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_max_people_range check (max_people between 1 and 9999)
);

create index events_community_id_idx on public.events (community_id);
create index events_host_id_idx on public.events (host_id);
create index events_repeat_group_id_idx on public.events (repeat_group_id);
create index events_start_at_idx on public.events (start_at);

-- RSVP-gated call/stream link for online and hybrid events. One row per event.
create table public.event_online_links (
  event_id uuid primary key references public.events (id) on delete cascade,
  online_url text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Additional hosts who manage the event and can read its online link.
create table public.event_cohosts (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

-- Scout audience: the member ids invited when events.audience = 'scout'.
create table public.event_invites (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  reason text,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index event_invites_user_id_idx on public.event_invites (user_id);

-- Metadata kept from a public-page link import (Luma, Meetup, Eventbrite,
-- Partiful or a generic page with Open Graph / JSON-LD).
create table public.event_sources (
  event_id uuid primary key references public.events (id) on delete cascade,
  source_site text not null default 'other',
  raw_data jsonb not null default '{}'::jsonb,
  imported_at timestamptz not null default now()
);
