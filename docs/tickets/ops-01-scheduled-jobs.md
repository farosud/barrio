# Ops 01: scheduled runs of the background jobs on the preview

**Status:** in review
**Branches:** `ops/scheduled-jobs-routes` (routes and Vercel cron), `ops/scheduled-jobs-workflow` (GitHub Actions schedule)
**Approved by:** Emi, 13 Dec 2026. Hard rule: free, no money spent, no plan upgrade.

## Problem

The jobs (`pnpm job:reminders`, `job:push`, `job:waves`) were local scripts with no scheduler. On the preview nothing opened a wave on its date, wrote reminders or marked no-shows.

## Change

- `/api/cron/<job>` routes (GET): `waves`, `no-shows`, `promotion`, `push`, `reminders`. Each answers 401 unless `Authorization: Bearer ${CRON_SECRET}` matches (and 401 for everyone when `CRON_SECRET` is not set). Each calls the same `lib/*/job.ts` function the scripts call, with a service-role client, and answers JSON: 200 `{ job, ok, ranAt, result }`, or 500 `{ ok: false, error }`. They are idempotent, so overlapping or repeated calls write nothing twice.
- `vercel.json` crons (Vercel Hobby runs a cron at most once a day): `waves`, `no-shows`, `promotion`, daily. Vercel sends `CRON_SECRET` itself and cron requests get past Deployment Protection.
- A GitHub Actions schedule (second PR) for what has to run more often: `reminders`, `push`, `waves`, `no-shows` hourly (minute 07).
- `CRON_SECRET` is a random value set as a sensitive Vercel env var (production and preview) and as a GitHub Actions secret. No secret is in the repo, the docs or this note.

## Not changed

- Email stays off (`EMAIL_TO_LOCAL_MAILPIT` is not set on Vercel), so the reminders route only writes in-app notices and marks them handled, like the script.
- Web push stays off on the preview (`WEB_PUSH_ENABLED` is not set), so the push route answers `enabled: false` and sends nothing. Turning push on is a separate decision.
- `pnpm job:reminders` keeps running every step locally.

## Tests

- `lib/cron/cron.test.ts` (31 cases): the secret check (exact match only, fail closed with no secret), the service-role client, and for each of the five routes: 401 without or with a wrong secret and nothing runs, 200 with the job's result, 500 when the job throws.
