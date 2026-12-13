# Ticket P0G-10 — link import re-sync every 6 hours

**Status:** in review
**Branch:** `feat/relink-job`
**Spec:** 3.6 ("keeps the source URL and re-syncs every 6 hours until the event ends")

## Scope

- `GET /api/cron/link-resync` (bearer `CRON_SECRET`, like the other jobs), called from the hourly `scheduled-jobs` workflow. A daily Vercel cron would not be enough, so there is no `vercel.json` entry.
- `resyncImportedEvents()` picks up to 20 published, upcoming imported plans whose last check is more than 5.5 h old (never-checked first), so each plan is re-read about every 6 hours. Pages are fetched with a 6 s timeout, 5 at a time, through the same `importEventFromUrl()` as the import (public http(s) only).
- `resync_imported_event()` (SECURITY DEFINER, **service_role only**: revoked from public, anon and authenticated, so it is not in the members' allowlist) applies a changed start or end time **only if the source's startDate or endDate differ from what was stored at the last sync**. A time the host edited by hand is therefore kept while the page hasn't moved. A real change bumps `ics_sequence` and notifies the people who are going (`event_changed`, deduped per RSVP and sequence).
- Idempotent: the same page twice writes nothing the second time; a failed read records `event_sources.sync_error` and the plan is tried again in about 6 h.
- Never guesses a time zone: a page time with no offset is recorded as a failed sync, not applied.
- Not synced: location, title, cover. Not built: telling the host that a sync failed.

## Acceptance criteria

- `lib/events/resync-job.test.ts` (fake page and client, no real site) and `lib/cron/cron.test.ts` (401 without the secret, 200 with it).
- `supabase/tests/source_resync_test.sql`: grants, unchanged page is a no-op, a change moves the plan and notifies once, idempotent, cancelled plans untouched.
