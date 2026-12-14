-- Community purpose: a short text where the community's admin says what the
-- community does and what it is for. When it is saved, a model writes plan
-- ideas for that community from it (lib/suggestions/community-ideas.ts); they
-- are stored in community_plan_ideas and the proponer "ideas para vos" deck
-- deals them instead of the general ideas.
-- Members of the community can read the purpose through the existing
-- "communities read own communities" policy; only an admin can change it,
-- through set_community_purpose() below.

alter table public.communities add column if not exists purpose text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'communities_purpose_length_check') then
    alter table public.communities
      add constraint communities_purpose_length_check check (purpose is null or char_length(purpose) <= 600);
  end if;
end;
$$;

-- Admin-only, same shape and audit trail as set_invite_limits_enabled().
-- An empty text clears the purpose.
create or replace function public.set_community_purpose(p_community_id uuid, p_purpose text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  clean text := nullif(btrim(coalesce(p_purpose, '')), '');
  before_value text;
  found_id uuid;
begin
  if caller is null or not public.is_community_admin(p_community_id, caller) then
    raise exception 'solo un admin puede cambiar los ajustes';
  end if;

  if clean is not null and char_length(clean) > 600 then
    raise exception 'el texto puede tener hasta 600 caracteres';
  end if;

  select c.id, c.purpose into found_id, before_value from public.communities c where c.id = p_community_id for update;
  if found_id is null then
    raise exception 'comunidad no encontrada';
  end if;
  if before_value is not distinct from clean then
    return clean;
  end if;

  update public.communities set purpose = clean, updated_at = now() where id = p_community_id;
  insert into public.panel_audit_log (community_id, actor_id, action, target_id, details)
    values (p_community_id, caller, 'settings_update', p_community_id,
            jsonb_build_object('before', jsonb_build_object('purpose', before_value),
                               'after', jsonb_build_object('purpose', clean)));
  return clean;
end;
$$;

revoke execute on function public.set_community_purpose(uuid, text) from public, anon;
grant execute on function public.set_community_purpose(uuid, text) to authenticated;

-- The ideas written for a community. Members of the community read them (the
-- deck is dealt with the member's own session); nobody writes rows directly:
-- replace_community_plan_ideas() is the only way in, and it is admin-only.
create table if not exists public.community_plan_ideas (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  -- Used as plan_suggestions.template_id, so it follows the same shape.
  idea_id text not null check (idea_id ~ '^c-[a-z0-9]{2,40}$'),
  position integer not null check (position >= 0),
  title text not null check (char_length(title) between 8 and 90),
  line text not null check (char_length(line) between 8 and 200),
  type public.event_type not null check (type in ('casual_meetup', 'dinner', 'workshop', 'group_call', 'podcast_live')),
  location_type public.location_type not null check (location_type in ('in_person', 'online')),
  weekday smallint not null check (weekday between 0 and 6),
  "time" text not null check ("time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  capacity integer not null check (capacity between 2 and 100),
  venue_categories text[] not null default '{}' check (
    cardinality(venue_categories) <= 3
    and venue_categories <@ array['restaurante', 'bar', 'cafe', 'vinoteca', 'parque', 'cowork', 'libreria', 'centro_cultural', 'bodega', 'plaza']::text[]
  ),
  place_hint text not null check (char_length(place_hint) between 1 and 60),
  topics text[] not null default '{}' check (cardinality(topics) <= 3),
  created_at timestamptz not null default now(),
  constraint community_plan_ideas_key unique (community_id, idea_id)
);

create index if not exists community_plan_ideas_community_idx on public.community_plan_ideas (community_id, position);

alter table public.community_plan_ideas enable row level security;

drop policy if exists "community_plan_ideas read by members" on public.community_plan_ideas;
create policy "community_plan_ideas read by members"
  on public.community_plan_ideas for select
  to authenticated
  using (public.is_member_of(community_plan_ideas.community_id, auth.uid()));

revoke all on public.community_plan_ideas from anon;
revoke insert, update, delete, truncate on public.community_plan_ideas from authenticated;
grant select on public.community_plan_ideas to authenticated;

-- Replaces every idea of a community with the given list (at most 40; an
-- empty list clears them). Admin-only. The table's checks validate each row,
-- so a bad idea fails the whole call and the old ideas stay.
create or replace function public.replace_community_plan_ideas(p_community_id uuid, p_ideas jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  before_count integer;
  after_count integer;
begin
  if caller is null or not public.is_community_admin(p_community_id, caller) then
    raise exception 'solo un admin puede cambiar los ajustes';
  end if;

  if p_ideas is null or jsonb_typeof(p_ideas) <> 'array' or jsonb_array_length(p_ideas) > 40 then
    raise exception 'lista de ideas inválida';
  end if;

  perform 1 from public.communities c where c.id = p_community_id for update;
  if not found then
    raise exception 'comunidad no encontrada';
  end if;

  select count(*)::integer into before_count from public.community_plan_ideas where community_id = p_community_id;
  delete from public.community_plan_ideas where community_id = p_community_id;

  insert into public.community_plan_ideas
    (community_id, idea_id, position, title, line, type, location_type, weekday, "time", capacity, venue_categories, place_hint, topics)
  select
    p_community_id,
    i.idea ->> 'idea_id',
    (i.ord - 1)::integer,
    i.idea ->> 'title',
    i.idea ->> 'line',
    (i.idea ->> 'type')::public.event_type,
    (i.idea ->> 'location_type')::public.location_type,
    (i.idea ->> 'weekday')::smallint,
    i.idea ->> 'time',
    (i.idea ->> 'capacity')::integer,
    coalesce((select array_agg(v) from jsonb_array_elements_text(coalesce(i.idea -> 'venue_categories', '[]'::jsonb)) as v), '{}'::text[]),
    i.idea ->> 'place_hint',
    coalesce((select array_agg(left(t, 24)) from jsonb_array_elements_text(coalesce(i.idea -> 'topics', '[]'::jsonb)) as t), '{}'::text[])
  from jsonb_array_elements(p_ideas) with ordinality as i(idea, ord);

  get diagnostics after_count = row_count;

  insert into public.panel_audit_log (community_id, actor_id, action, target_id, details)
    values (p_community_id, caller, 'settings_update', p_community_id,
            jsonb_build_object('before', jsonb_build_object('plan_ideas', before_count),
                               'after', jsonb_build_object('plan_ideas', after_count)));
  return after_count;
end;
$$;

revoke execute on function public.replace_community_plan_ideas(uuid, jsonb) from public, anon;
grant execute on function public.replace_community_plan_ideas(uuid, jsonb) to authenticated;
