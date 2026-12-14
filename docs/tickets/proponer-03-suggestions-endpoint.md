# proponer-03: suggestions cursor endpoint

PM ticket BPB-42. Spec section 5 and section 12 PR 3.

## Scope
- `GET /api/c/[slug]/suggestions?cursor&limit&exclude` (`app/api/c/[slug]/suggestions/route.ts`): signed-in members of that community only (401 / 404 otherwise, 403 for a platform-suspended account, 400 for bad params). `cache-control: no-store`.
- `lib/suggestions/service.ts`: reads the member's real signals with their own session (interests, availability, modality, attended types, their own card events from the last 28 days, this week's published plan count), deals the deck, materializes the batch with `deal_suggestions()`, and attaches iría counts from `get_suggestion_interest_counts()`. A card whose venue isn't in `public.venues` is dropped.
- `lib/suggestions/api.ts`: query parsing (zod) and the `SuggestionCard` JSON. `exclude` takes card ids (uuid, max 30).

## Not yet
- `invitees` is always empty: suggesting people needs its own privacy-checked SQL (spec 2.1).
- `happening` is always null until remix sets `events.source_suggestion_id` (PR 6).
- Distance is always null (no geolocation, D9). City is `SUGGESTIONS_DEFAULT_CITY` ("Mendoza") until communities have a city.
