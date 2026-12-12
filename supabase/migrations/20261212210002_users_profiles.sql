-- Ticket 002: users and profiles.
--
-- Profile data is split in two tables so row level security can draw a hard
-- line between what fellow community members can read and what stays
-- private to the member themself:
--   - public.profiles: display name, bio, interests, goals, archetypes.
--     Readable by the owner and by members who share a community with them.
--   - public.profile_private: zones, availability, the agent-sourced
--     summary and preferences, the scout opt-out switch, and the raw social
--     handles with their visibility toggles. Readable by the owner only.
-- Socials are exposed to other members through get_visible_social_links()
-- (see 20261212210008_social_links_function.sql), which only returns a
-- handle when its visibility toggle is on.

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references public.users (id) on delete cascade,
  display_name text,
  bio text,
  interests text[] not null default '{}',
  goals text,
  -- Archetypes from the onboarding agent prompt (ticket 004). Shown on the
  -- profile as chips; not a private field.
  archetype text,
  secondary_archetype text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_archetype_check check (
    archetype is null or archetype in (
      'conector', 'anfitrion', 'explorador', 'constructor', 'pensador', 'aventurero', 'tranqui'
    )
  ),
  constraint profiles_secondary_archetype_check check (
    secondary_archetype is null or secondary_archetype in (
      'conector', 'anfitrion', 'explorador', 'constructor', 'pensador', 'aventurero', 'tranqui'
    )
  )
);

create table public.profile_private (
  user_id uuid primary key references public.users (id) on delete cascade,
  zones text[] not null default '{}',
  availability jsonb not null default '{}'::jsonb,
  -- "esto entendimos de vos": the stripped agent-paste summary, never the raw paste.
  agent_summary text,
  -- The structured agent-sourced profile (intro/extro, group size, formats, modality...).
  preferences jsonb not null default '{}'::jsonb,
  -- "que Barrio me sugiera para planes" (ticket 004/012). On by default.
  scout_suggestions_enabled boolean not null default true,
  x_handle text,
  github_handle text,
  linkedin_handle text,
  x_visible boolean not null default false,
  github_visible boolean not null default false,
  linkedin_visible boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Notification and reminder preferences (ticket 010 defines the full set).
create table public.preferences (
  user_id uuid primary key references public.users (id) on delete cascade,
  email_reminders_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Keep public.users / profiles / profile_private / preferences in sync with auth.users.
create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id) values (new.id);
  insert into public.profiles (user_id) values (new.id);
  insert into public.profile_private (user_id) values (new.id);
  insert into public.preferences (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();
