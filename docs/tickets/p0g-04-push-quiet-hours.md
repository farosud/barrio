# Ticket P0G-04 — Push quiet hours

**Status:** in review
**Branch:** `feat/push-quiet-hours`
**Spec:** 3.10 ("quiet hours default 23:00 to 8:00, except safety and event-changed-within-2-hours")

## Scope

- `lib/push/quiet-hours.ts`: 23:00-08:00 in America/Argentina/Mendoza, the zone every community uses today.
- The scheduled push job (`sendPendingPushes`: cron route and scripts) leaves non-urgent notices unclaimed during quiet hours, so the first run after 08:00 sends them. `event_changed`, `event_cancelled` and any `safety*` type always go out.
- Simplification: event changes bypass quiet hours whether or not the plan is within 2 hours (the pending row doesn't carry the start time).
- Not built: a per-member quiet-hours setting, and per-community zones for the check.

## Acceptance criteria

- `lib/push/quiet-hours.test.ts` and the new case in `lib/push/job.test.ts`.
