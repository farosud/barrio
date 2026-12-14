# proponer 05 — real Mendoza venues in the deck

Goal: let members scroll real places instead of the "(demo)" list.

- Migration `20261214240001_venues_rating_photos`: `venues.rating`, `rating_count` (ranking only, never shown), `photo_urls` (hotlink URLs, max 10).
- `scripts/load-venues.mjs <json> <project-ref> [--dry-run]`: upserts the treg/Google Maps export through the Management API (`SUPABASE_ACCESS_TOKEN`). The JSON stays out of the repo. It skips non-OPERATIONAL places and unused categories (climbing gyms) and retires rows that leave the file.
- `DbVenueSource` (default when a session exists; `VENUE_SOURCE=seed` forces the demo list). Real rows hide the demo ones.
- Ranking: `lib/suggestions/venue-rank.ts` + `VENUE_QUALITY` (rating ≥4.3 with ≥50 reviews first, ≥4.0/20 next). Category mixing is in `diversify()`: the next card comes from a category not in the last 5 when possible, and a category appears at most twice per 6 cards.
- New categories `bodega`, `plaza`. New ideas: picnic con mate (plaza/parque), degustación en bodega, after de cerveza (bar).
- Photos: `<img referrerpolicy="no-referrer">`, category cover on error, credit "Google Maps". Never proxied or cached.
