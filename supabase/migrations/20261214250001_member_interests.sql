-- Interests Barrio learns from a member's public social profile (X first):
-- what they seem to be into, taken from their bio and last 10 posts by a
-- rule-based extractor (lib/interests). Private to the member.
--
-- Who can do what (no SECURITY DEFINER function, RLS only):
--   member_interests          each member reads, inserts, updates and deletes
--                             only their own rows. Nobody else reads them:
--                             not other members, not hosts, not organizers.
--                             Server code ranks suggestions with the member's
--                             own session, so it needs no wider access.
--   member_interest_sources   one row per (member, network): the handle read,
--                             when, and what came back. Same own-rows rule.
--
-- Deleting the account removes both (on delete cascade from public.users, the
-- same path as every other personal table); the data export includes both.
--
-- A label is only ever one of the fixed taxonomy labels (lib/interests/
-- taxonomy.ts), never free text from a post. The database enforces size and
-- shape, not the list, so adding an interest to the taxonomy needs no migration.

create table if not exists public.member_interests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  -- The network the interest was read from; "x" for now, later "linkedin", "github".
  source text not null check (source ~ '^[a-z0-9_]{1,24}$'),
  label text not null check (length(label) between 1 and 60),
  kind text not null check (kind in ('activity', 'topic', 'place', 'plan')),
  -- 0 (barely) to 1 (all over their posts).
  weight numeric(3, 2) not null check (weight > 0 and weight <= 1),
  -- The member hid it: kept (so a refresh doesn't bring it back as new) but
  -- not shown in their resumen and not used for suggestions.
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source, label)
);

create index if not exists member_interests_user_idx on public.member_interests (user_id);

create table if not exists public.member_interest_sources (
  user_id uuid not null references public.users (id) on delete cascade,
  source text not null check (source ~ '^[a-z0-9_]{1,24}$'),
  -- The bare handle that was read, so a changed handle is noticed.
  handle text not null check (length(handle) between 1 and 100),
  status text not null check (status in ('ok', 'not_found', 'unavailable')),
  last_synced_at timestamptz not null default now(),
  -- Labels the member deleted: a refresh must not bring them back.
  muted_labels text[] not null default '{}' check (cardinality(muted_labels) <= 100),
  primary key (user_id, source)
);

-- Keeps updated_at honest on any update. Not a definer: it runs as the caller.
create or replace function public.touch_member_interest_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Only the trigger calls it: nobody needs to execute it over the API.
revoke all on function public.touch_member_interest_updated_at() from public, anon, authenticated;

drop trigger if exists member_interests_touch on public.member_interests;
create trigger member_interests_touch
  before update on public.member_interests
  for each row execute function public.touch_member_interest_updated_at();

-- RLS -----------------------------------------------------------------------

alter table public.member_interests enable row level security;
alter table public.member_interest_sources enable row level security;

revoke all on public.member_interests, public.member_interest_sources from anon;
revoke truncate on public.member_interests, public.member_interest_sources from authenticated;

drop policy if exists "member interests read own" on public.member_interests;
create policy "member interests read own"
  on public.member_interests for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "member interests insert own" on public.member_interests;
create policy "member interests insert own"
  on public.member_interests for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "member interests update own" on public.member_interests;
create policy "member interests update own"
  on public.member_interests for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "member interests delete own" on public.member_interests;
create policy "member interests delete own"
  on public.member_interests for delete
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "member interest sources read own" on public.member_interest_sources;
create policy "member interest sources read own"
  on public.member_interest_sources for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "member interest sources insert own" on public.member_interest_sources;
create policy "member interest sources insert own"
  on public.member_interest_sources for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "member interest sources update own" on public.member_interest_sources;
create policy "member interest sources update own"
  on public.member_interest_sources for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "member interest sources delete own" on public.member_interest_sources;
create policy "member interest sources delete own"
  on public.member_interest_sources for delete
  to authenticated
  using (user_id = auth.uid());
