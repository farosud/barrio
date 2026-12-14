-- Proponer "ideas para vos" scroll, PR 2 (spec section 9): venues, plan
-- suggestions, iría interest, card events, and a link from events back to
-- the suggestion they were remixed from.
--
-- Who can do what:
--   venues              read by any signed-in user; written only by the
--                       service role (seed / ingest jobs).
--   plan_suggestions    read by active members of the community; rows are
--                       created only through deal_suggestions() (idempotent).
--   suggestion_interest each person reads, inserts and deletes only their own
--                       rows; insert also needs active membership in the
--                       suggestion's community and a verified email. Nobody
--                       reads anyone else's rows; counts come from definers.
--   suggestion_events   insert and read your own rows only.
--
-- Product defaults (lib/suggestions/config.ts): hosts who remix see only a
-- count of who said iría, never names (D3), so the host function returns a
-- count. Counts under 2 are hidden unless the only interest is the viewer's.

create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source ~ '^[a-z0-9_-]{1,32}$'),
  source_ref text not null check (length(source_ref) between 1 and 200),
  name text not null check (length(name) between 1 and 200),
  neighborhood text,
  city text not null,
  address text,
  lat double precision,
  lng double precision,
  categories text[] not null default '{}',
  photo_path text,
  photo_credit text,
  photo_color text,
  capacity_hint integer check (capacity_hint is null or capacity_hint between 1 and 9999),
  licence jsonb not null default '{}'::jsonb,
  fetched_at timestamptz not null default now(),
  retired_at timestamptz,
  unique (source, source_ref)
);

create index if not exists venues_city_idx on public.venues (city) where retired_at is null;

create table if not exists public.plan_suggestions (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  template_id text not null check (template_id ~ '^[a-z0-9-]{1,64}$'),
  venue_id uuid references public.venues (id) on delete set null,
  type public.event_type not null,
  location_type public.location_type not null,
  weekday smallint not null check (weekday between 0 and 6),
  "time" text not null check ("time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  capacity integer not null check (capacity between 1 and 9999),
  topics text[] not null default '{}',
  copy jsonb,
  threshold_notified_at timestamptz,
  created_at timestamptz not null default now(),
  -- Card identity is the content key: one row per (community, template, venue).
  -- A venue-less idea (venue_id null) is still one row per community.
  constraint plan_suggestions_content_key unique nulls not distinct (community_id, template_id, venue_id),
  -- Lets events reference (id, community_id) so a plan can only point at a
  -- suggestion from its own community.
  constraint plan_suggestions_id_community unique (id, community_id)
);

create index if not exists plan_suggestions_community_idx on public.plan_suggestions (community_id);

create table if not exists public.suggestion_interest (
  suggestion_id uuid not null references public.plan_suggestions (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  notified_event_id uuid references public.events (id) on delete set null,
  primary key (suggestion_id, user_id)
);

create index if not exists suggestion_interest_user_idx on public.suggestion_interest (user_id);

create table if not exists public.suggestion_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  suggestion_id uuid not null references public.plan_suggestions (id) on delete cascade,
  kind text not null check (kind in ('seen', 'dismiss', 'iria_on', 'iria_off', 'remix_open', 'remix_published')),
  reason text check (reason in ('venue', 'type', 'day', 'been')),
  created_at timestamptz not null default now(),
  constraint suggestion_events_reason_only_on_dismiss check (reason is null or kind = 'dismiss')
);

create index if not exists suggestion_events_user_idx on public.suggestion_events (user_id, created_at desc);
create index if not exists suggestion_events_suggestion_idx on public.suggestion_events (suggestion_id);

alter table public.events add column if not exists source_suggestion_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'events_source_suggestion_fk') then
    alter table public.events
      add constraint events_source_suggestion_fk
      foreign key (source_suggestion_id, community_id)
      references public.plan_suggestions (id, community_id)
      on delete set null (source_suggestion_id);
  end if;
end $$;

create index if not exists events_source_suggestion_idx on public.events (source_suggestion_id) where source_suggestion_id is not null;

-- RLS -----------------------------------------------------------------------

alter table public.venues enable row level security;
alter table public.plan_suggestions enable row level security;
alter table public.suggestion_interest enable row level security;
alter table public.suggestion_events enable row level security;

revoke all on public.venues, public.plan_suggestions, public.suggestion_interest, public.suggestion_events from anon;
revoke insert, update, delete, truncate on public.venues, public.plan_suggestions from authenticated;
revoke update, truncate on public.suggestion_interest, public.suggestion_events from authenticated;
revoke delete on public.suggestion_events from authenticated;

drop policy if exists "venues read by signed-in users" on public.venues;
create policy "venues read by signed-in users"
  on public.venues for select
  to authenticated
  using (true);

drop policy if exists "plan suggestions read by members" on public.plan_suggestions;
create policy "plan suggestions read by members"
  on public.plan_suggestions for select
  to authenticated
  using (public.is_member_of(community_id, auth.uid()));

drop policy if exists "suggestion interest read own" on public.suggestion_interest;
create policy "suggestion interest read own"
  on public.suggestion_interest for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "suggestion interest insert own" on public.suggestion_interest;
create policy "suggestion interest insert own"
  on public.suggestion_interest for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and notified_event_id is null
    and exists (select 1 from public.users u where u.id = auth.uid() and u.email_verified_at is not null)
    and exists (
      select 1 from public.plan_suggestions s
      where s.id = suggestion_id and public.is_member_of(s.community_id, auth.uid())
    )
  );

drop policy if exists "suggestion interest delete own" on public.suggestion_interest;
create policy "suggestion interest delete own"
  on public.suggestion_interest for delete
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "suggestion events read own" on public.suggestion_events;
create policy "suggestion events read own"
  on public.suggestion_events for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "suggestion events insert own" on public.suggestion_events;
create policy "suggestion events insert own"
  on public.suggestion_events for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.plan_suggestions s
      where s.id = suggestion_id and public.is_member_of(s.community_id, auth.uid())
    )
  );

-- Definer functions -----------------------------------------------------------

-- Materializes a dealt batch: one plan_suggestions row per card on first
-- deal (insert ... on conflict do nothing), and returns the ids for every
-- card in the batch. Venue cards name the venue by (source, source_ref) and
-- are skipped if that venue isn't in public.venues or is retired. At most
-- 30 cards per call. The app renders cards from its own templates; the row's
-- type, day and size are what the first deal saw.
create or replace function public.deal_suggestions(p_community_id uuid, p_cards jsonb)
returns table (suggestion_id uuid, template_id text, venue_source text, venue_source_ref text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'deal_suggestions requires an authenticated caller';
  end if;
  if not public.is_member_of(p_community_id, caller) then
    raise exception 'only a member of the community can deal its suggestions';
  end if;
  if p_cards is null or jsonb_typeof(p_cards) <> 'array' then
    raise exception 'cards must be a json array';
  end if;
  if jsonb_array_length(p_cards) > 30 then
    raise exception 'at most 30 cards per batch';
  end if;

  return query
  with cards as (
    select
      c->>'template_id' as template_id,
      nullif(c->>'venue_source', '') as venue_source,
      nullif(c->>'venue_source_ref', '') as venue_source_ref,
      (c->>'type')::public.event_type as type,
      (c->>'location_type')::public.location_type as location_type,
      (c->>'weekday')::smallint as weekday,
      c->>'time' as "time",
      (c->>'capacity')::integer as capacity,
      coalesce(array(select jsonb_array_elements_text(coalesce(c->'topics', '[]'::jsonb))), '{}') as topics
    from jsonb_array_elements(p_cards) as c
  ),
  resolved as (
    select cards.*, v.id as venue_id
    from cards
    left join public.venues v
      on v.source = cards.venue_source and v.source_ref = cards.venue_source_ref and v.retired_at is null
    where cards.venue_source is null or v.id is not null
  ),
  inserted as (
    insert into public.plan_suggestions as ps (community_id, template_id, venue_id, type, location_type, weekday, "time", capacity, topics)
    select p_community_id, r.template_id, r.venue_id, r.type, r.location_type, r.weekday, r."time", r.capacity, r.topics[1:5]
    from resolved r
    on conflict on constraint plan_suggestions_content_key do nothing
    returning ps.id, ps.template_id, ps.venue_id
  )
  select coalesce(i.id, ps.id), r.template_id, r.venue_source, r.venue_source_ref
  from resolved r
  left join inserted i on i.template_id = r.template_id and i.venue_id is not distinct from r.venue_id
  left join public.plan_suggestions ps
    on ps.community_id = p_community_id and ps.template_id = r.template_id and ps.venue_id is not distinct from r.venue_id;
end;
$$;

-- iría counts for cards the caller can see. Counts only, never who. A count
-- of 1 that isn't the caller's own tap is reported as 0 (1 could identify
-- someone). Only people who are still active members count.
create or replace function public.get_suggestion_interest_counts(p_ids uuid[])
returns table (suggestion_id uuid, interest_count integer, mine boolean)
language sql
stable
security definer
set search_path = public
as $$
  with visible as (
    select s.id, s.community_id
    from public.plan_suggestions s
    where s.id = any (p_ids[1:100])
      and public.is_member_of(s.community_id, auth.uid())
  ),
  counted as (
    select v.id,
      count(i.user_id) filter (where public.is_member_of(v.community_id, i.user_id))::integer as n,
      coalesce(bool_or(i.user_id = auth.uid()), false) as mine
    from visible v
    left join public.suggestion_interest i on i.suggestion_id = v.id
    group by v.id
  )
  select id, case when n < 2 and not mine then 0 else n end, mine
  from counted;
$$;

-- What a host who remixes a suggestion learns about the people who said
-- iría: how many can be invited (still members, no block with the host).
-- Only for a caller whose role can propose that type (publish or pending).
-- Default D3: a count, never names.
create or replace function public.get_suggestion_interest_for_host(p_suggestion_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  s public.plan_suggestions;
  caller_role public.member_role;
begin
  if caller is null then
    raise exception 'get_suggestion_interest_for_host requires an authenticated caller';
  end if;
  select * into s from public.plan_suggestions where id = p_suggestion_id;
  if s.id is null or not public.is_member_of(s.community_id, caller) then
    return null;
  end if;
  select role into caller_role from public.memberships where community_id = s.community_id and user_id = caller;
  if public.event_permission_outcome(caller_role, s.type) not in ('publish', 'pending') then
    return null;
  end if;
  return (
    select count(*)::integer
    from public.suggestion_interest i
    where i.suggestion_id = s.id
      and i.user_id <> caller
      and public.is_member_of(s.community_id, i.user_id)
      and not public.has_block_between(caller, i.user_id)
  );
end;
$$;

revoke execute on function public.deal_suggestions(uuid, jsonb) from public, anon;
revoke execute on function public.get_suggestion_interest_counts(uuid[]) from public, anon;
revoke execute on function public.get_suggestion_interest_for_host(uuid) from public, anon;
grant execute on function public.deal_suggestions(uuid, jsonb) to authenticated;
grant execute on function public.get_suggestion_interest_counts(uuid[]) to authenticated;
grant execute on function public.get_suggestion_interest_for_host(uuid) to authenticated;
