-- Ticket 017: create a community in 5 steps.
--
-- Communities gain an access mode (public / request / invite_only,
-- replacing the old plain `invite_only` boolean), a curated cover/accent
-- palette key pair, an editable rules/code-of-conduct text, and a creator.
--
-- Decision: `invite_only` is dropped rather than kept in sync - it is read
-- nowhere outside this migration and supabase/seed.sql (grepped across the
-- repo), so there is no second source of truth to keep consistent, and a
-- boolean + an enum that must always agree is a bug waiting to happen.
-- Every pre-existing community (ticket 005's seeded 'faro' and every
-- pgTAP fixture created through test_helpers.create_community(), which
-- never sets invite_only and so always got the column default of `true`)
-- backfills to 'invite_only' below before the column is dropped, keeping
-- every prior ticket's tests passing unchanged.
create type public.community_access_mode as enum ('public', 'request', 'invite_only');

alter table public.communities
  add column access_mode public.community_access_mode not null default 'invite_only',
  add column accent_key text,
  add column cover_key text,
  add column rules text,
  add column created_by uuid references public.users (id);

update public.communities
  set access_mode = case when invite_only then 'invite_only'::public.community_access_mode else 'public'::public.community_access_mode end;

alter table public.communities drop column invite_only;

-- The curated palette (lib/communities/palette.ts) is the single source of
-- truth for the 8 keys; this list must match PALETTE_KEYS exactly. One
-- selection sets both columns today (step 2 of the wizard picks one
-- cover/color combination), but they are kept as two columns since nothing
-- here requires them to always be equal in the future.
alter table public.communities add constraint communities_accent_key_check check (
  accent_key is null or accent_key in ('sunset', 'ocean', 'forest', 'berry', 'citrus', 'dusk', 'mint', 'rose')
);

alter table public.communities add constraint communities_cover_key_check check (
  cover_key is null or cover_key in ('sunset', 'ocean', 'forest', 'berry', 'citrus', 'dusk', 'mint', 'rose')
);

alter table public.communities add constraint communities_rules_length_check check (
  rules is null or char_length(rules) <= 2000
);
