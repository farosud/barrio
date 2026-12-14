# proponer-01: suggestion deck domain (no UI)

PM ticket BPB-42. Spec: proponer "ideas para vos" scroll, section 12 PR 1 (PM box: `barrio-qa/design-crit-1214/proponer/proponer-scroll-spec.md`).

## Scope
- `lib/suggestions/`: types, `VenueSource` and `PlanCopyGenerator` interfaces, `SeedVenueSource` with invented venues (every name ends in "(demo)"; no addresses, coordinates or photos), `TemplateCopy` (no model), env adapter selection (`VENUE_SOURCE`, `PLAN_COPY`).
- `deal()`: pure, deterministic dealer. seed = hash(userId, ISO week). Card id = content key (community + template + venue); position is only the cursor. Rule-based ranking, divider every 6th slot, venue-category and venue-window diversity, role filtering through `lib/policy`, seen to the tail, dismissed and remixed hidden, recycling instead of an end.
- Defaults Emi can flip, one place (`lib/suggestions/config.ts`): iría replaces guardar; hosts see a count only; iría invites don't count toward the scout limit; suggest-only types shown with "sugerir a organizadores"; threshold 5 with 1 ping per host per day; no geolocation.

## Out of scope
UI, database, endpoint (proponer-02, proponer-03).

## Acceptance
Vitest covers determinism, paging, identity, weekly reshuffle, dividers, diversity, role filtering, seen/dismissed/remixed, social proof, exclude, recycling, empty pool, capacity clamp and honest why lines.
