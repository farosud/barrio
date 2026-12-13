-- Ticket 018: waves. An admin opens a community in scheduled batches: a wave
-- is a name, a cohort tag, a size and an open date, and invite links attached
-- to it work only while it is open. Everyone who joins through a wave link
-- carries its tag.
--
-- Writes go through security-definer functions only (20261213200004). Tables
-- have RLS and no write policies, like every other table in this schema.

create type public.wave_status as enum ('scheduled', 'open', 'closed');

create table public.waves (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  name text not null,
  cohort_tag text not null,
  size integer not null,
  opens_at timestamptz,
  status public.wave_status not null default 'scheduled',
  opened_at timestamptz,
  closed_at timestamptz,
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now(),
  constraint waves_name_length check (char_length(name) between 1 and 60),
  constraint waves_name_not_blank check (name ~ '\S'),
  constraint waves_cohort_tag_format check (
    char_length(cohort_tag) between 1 and 30 and cohort_tag ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ),
  constraint waves_size_range check (size between 1 and 5000)
);

create unique index waves_community_name_idx on public.waves (community_id, lower(name));
create index waves_community_status_idx on public.waves (community_id, status);

alter table public.invites add column wave_id uuid references public.waves (id);
create index invites_wave_id_idx on public.invites (wave_id) where wave_id is not null;

-- Who joined through which wave. A table of its own, not columns on
-- memberships: memberships rows are readable by co-members, and the cohort
-- is for organizers and admins (and the person themself) only. The tag is
-- copied at join time so it stays put whatever happens to the wave.
create table public.wave_members (
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  wave_id uuid not null references public.waves (id),
  wave_tag text not null,
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id)
);

create index wave_members_wave_idx on public.wave_members (wave_id);

-- People who followed a link to a wave that has not opened yet and asked to
-- hear when it does ("ya entrás"). notified_at makes the notice once per
-- person per wave.
create table public.wave_waitlist (
  wave_id uuid not null references public.waves (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  invite_id uuid references public.invites (id) on delete set null,
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  primary key (wave_id, user_id)
);

create index wave_waitlist_user_idx on public.wave_waitlist (user_id) where notified_at is null;

alter table public.waves enable row level security;
alter table public.wave_members enable row level security;
alter table public.wave_waitlist enable row level security;

create policy "waves read by organizers and admins"
  on public.waves for select to authenticated
  using (public.is_organizer_or_admin(community_id, auth.uid()));

create policy "wave members read by self, organizers and admins"
  on public.wave_members for select to authenticated
  using (user_id = auth.uid() or public.is_organizer_or_admin(community_id, auth.uid()));

-- Admins never read the waitlist: who is waiting, and who a notice skipped
-- because of a block, stays private to the person.
create policy "wave waitlist read own"
  on public.wave_waitlist for select to authenticated
  using (user_id = auth.uid());

-- One more in-app type, 'wave_open' (the "ya entrás" notice). Extends ticket
-- 025's check (20261213170001): every type it allows stays valid.
alter table public.notification_preferences
  drop constraint if exists notification_preferences_type_check;

alter table public.notification_preferences
  add constraint notification_preferences_type_check
    check (type in (
      'reminder', 'rsvp_confirmation', 'event_changed', 'event_cancelled', 'feedback_request',
      'scout_invite', 'plan_decision',
      'announcement',
      'wave_open'
    ));
