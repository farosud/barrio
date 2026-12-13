# Ticket P0G-07 — "tu hora" for members in another time zone

**Status:** in review
**Branch:** `feat/tu-hora`
**Spec:** 3.21 ("members abroad see local time too") and 3.6 edge cases ("render in the community time zone with the member's local time shown when different")

## Scope

- `localTimeHint()` compares the wall clock in the community zone and in the viewer's zone at that instant. When they differ it returns "tu hora: vie, 18 dic, 23:00 (Madrid)"; when they agree, null.
- `LocalTimeHint` (client component) reads the viewer's zone from the browser after hydration, so nothing about it is stored or sent to the server. Shown under the time on the event page, the ticket and the feed cards.
- Not built: a saved time zone in the profile (the browser's zone is enough for now).

## Acceptance criteria

- `lib/time/local-hint.test.ts`: same zone, same wall clock, Madrid, Tokyo (next day), invalid input.
