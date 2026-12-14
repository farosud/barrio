# Ticket P0G-17 — event cover image upload

**Status:** in review
**Branch:** `feat/event-cover`
**Spec:** 3.6 (event field "cover"), data model `events.cover_url`

## What this adds

A host, co-host, organizer or admin can upload a cover for a plan on the edit screen ("portada" section), see it, replace it and remove it. Everyone in the community sees it at the top of the plan page.

## Storage (Supabase free tier)

- Private bucket `event-covers`, created by the migration: **5 MB per file, JPEG / PNG / WebP only**. The Storage API enforces both; the browser checks first so the error is friendly.
- Object path `<community_id>/<event_id>/<uuid>.<jpg|png|webp>`; `events.cover_url` stores that path.
- Free-tier headroom: 1 GB of storage in total, so about 200 full-size covers at the 5 MB cap and far more in practice. No paid feature is used (no image transformations, no CDN add-on).
- Not public. The page renders a one-hour signed URL made with the viewer's own session, so a private community's covers can't be fetched by someone who only has a URL.

## RLS on `storage.objects` (bucket `event-covers` only)

| Action | Who |
|---|---|
| read | a current member of the path's community |
| upload | someone who `manages_event()` the event in the path (host, co-host, organizer, admin); the community folder has to be the event's own community; the name has to match the path shape and extension list |
| delete | same as upload |
| update | nobody (every upload gets a new uuid name) |

The two policy helpers are security invoker and only wrap `manages_event()` / `is_member_of()`. `set_event_cover(event_id, path|null)` is the only way to point an event at a file: it re-checks `manages_event()`, an open plan (pending or published), that the path belongs to this event's folder, and that the file exists. It is on the grants allowlist (sec-01).

## How the upload goes

The browser uploads straight to the bucket under the member's own session (a Server Action body is capped at 1 MB), then a Server Action calls `set_event_cover()`. If that fails the file is removed again; when a cover is replaced or removed the old file is removed too. `cover_url` values that are not an uploaded-cover path (an old or imported value) are never shown.

## Not built

- Choosing a cover while proposing a plan: the file path needs the event id, so the cover is added from the edit screen right after creating. (The plan page already links to "editar plan".)
- Covers in the feed cards, and resizing or cropping. Open question: do you want feed thumbnails, and should we downscale on upload (needs a client-side canvas step, no paid service)?
- Orphan cleanup when a plan is deleted along with its community: files stay until removed from the Storage dashboard.

## Tests

- `supabase/tests/event_cover_test.sql` (27 assertions): bucket config, grants, who can upload (host, co-host yes; member, other community's host, outsider no; wrong extension, wrong folder, wrong community no), who can read, and `set_event_cover` (forbidden, bad path, missing file, set, clear, cancelled plan).
- `lib/events/cover.test.ts`: type and size rules, path shape.
- `e2e/event-cover.spec.ts`: wrong type refused in the browser; a real upload shows on the edit screen and on the plan page via a signed URL; remove.
