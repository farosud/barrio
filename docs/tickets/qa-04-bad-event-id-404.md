# Ticket QA-04 — A malformed event id is a 404

**Status:** in review
**Branch:** `fix/bad-event-id-404`
**Found by:** phone QA sweep of the Vercel preview, 13 Dec 2026

## Problem

`/c/faro/events/not-a-uuid` ended in Next's "This page couldn't load / A server error occurred" screen (Postgres refuses the id) and a React error in the console. A well-formed id that does not exist already gave a proper 404.

## Scope

- `isUuid()` in `lib/events/ids.ts`.
- The five event screens (detail, edit, check-in, feedback, ticket) call `notFound()` when the id is not a uuid, before any query.

## Acceptance criteria

- All five routes show the 404 page for `not-a-uuid` (Playwright, `e2e/not-found.spec.ts`); `isUuid` has unit tests.
