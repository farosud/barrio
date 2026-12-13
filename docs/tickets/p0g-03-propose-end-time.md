# Ticket P0G-03 — End time when proposing a plan

**Status:** in review
**Branch:** `feat/propose-end-time`
**Spec:** 3.6 fields ("start and end (community time zone)")

## Problem

The edit form had an optional end time, but the propose form didn't, so new plans had no end (feedback windows and announcements fall back to a default length). Imported links with an `endDate` dropped it.

## Scope

- Optional "hora de fin" on the propose form, validated like the edit form (must be after the start, community time zone).
- The link import fills it from the source's `endDate`.
- `propose_event` already takes `p_end_at` and offsets it for weekly repeats; no migration.

## Acceptance criteria

- `lib/events/validation.test.ts` covers no end, a valid end and an end before the start.
