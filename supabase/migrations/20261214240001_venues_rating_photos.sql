-- Proponer scroll: real venues. Adds the source rating (used only to rank,
-- never shown) and hotlinked photo URLs. Barrio never stores or proxies the
-- image bytes: the client loads them with referrerpolicy="no-referrer" and
-- falls back to the category cover when a URL dies. Rows come from
-- scripts/load-venues.mjs; the source JSON is never committed.

alter table public.venues
  add column if not exists rating numeric(2, 1) check (rating is null or rating between 0 and 5),
  add column if not exists rating_count integer check (rating_count is null or rating_count >= 0),
  add column if not exists photo_urls text[] not null default '{}'
    check (cardinality(photo_urls) <= 10);

comment on column public.venues.rating is 'Source rating 0-5, for ranking only (lib/suggestions/venue-rank.ts).';
comment on column public.venues.photo_urls is 'Hotlinked https photo URLs. Never fetched, proxied or cached by Barrio.';

create index if not exists venues_city_live_idx on public.venues (city) where retired_at is null;
