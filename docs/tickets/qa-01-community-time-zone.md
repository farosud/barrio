# Ticket QA-01 — Event times use the community's time zone

**Status:** in review
**Branch:** `fix/community-time-zone`
**Found by:** phone QA sweep of the Vercel preview, 13 Dec 2026
**Rule:** Local only: no deploys beyond the protected preview, no secrets in the repo.

## Problem

The server runs in UTC. Three things used the server's zone instead of the community's (`communities.time_zone`, `America/Argentina/Mendoza` for Faro):

- Proposing and editing read the "día y hora" field with `new Date("2026-12-22T19:00")`, so a plan typed as 19:00 was stored as 19:00 UTC, which is 16:00 in Mendoza. Every plan created on the preview was three hours late, and its calendar link, check-in window and reminders were three hours late with it.
- The feed, event page, queue, tickets, mis planes and join requests printed times with `toLocaleTimeString()`, so they showed UTC.
- "Planes recomendados" prefilled the form from the browser's clock but cut it with `toISOString()` (UTC), so a 19:00 idea became 22:00 on a phone in Mendoza.

## Scope

- New `lib/time/zone.ts`: `parseZonedLocal`, `toZonedLocal`, `formatDay`, `formatClock`.
- Propose, edit and scout preview parse the field in the community's zone; both forms get a `timeZone` prop so the "fecha futura" check agrees with the server.
- Edit form shows the stored time in the community's zone.
- `nextOccurrence` becomes `nextOccurrenceLocal` (zone-aware, returns a datetime-local value).
- Display sites listed in the PR use `formatDay` / `formatClock` with the community's zone.

## Out of scope

- Profile pages that print only a date (token created, report date).
- The check-in screen's own clock (it runs in the browser).
- Re-dating plans already stored on the preview (seed and QA data are invented).

## Acceptance criteria

- A plan typed as 19:00 is stored as 22:00 UTC and shown as 07:00 p. m. everywhere, with the server in UTC.
- The edit form shows 19:00 for that plan.
- Unit tests pass under `TZ=UTC` and `TZ=America/Argentina/Mendoza`.
