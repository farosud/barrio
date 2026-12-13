# Decision 4: waves open automatically on their open date

**Status:** in review
**Branch:** `decisions/waves-auto-open`
**Decided by:** Emi, 13 Dec 2026 ("4- automatically")

## Change

- New migration `20261213240002_waves_auto_open.sql`:
  - The body of `open_wave()` moves into `open_wave_with_opener(wave, opener)`, revoked from every API role. `open_wave()` keeps its signature and admin check and calls it, so the manual open is unchanged for admins.
  - New `open_due_waves(p_now)`, callable by `service_role` only. It opens every `scheduled` wave with an `opens_at` at or before `p_now`, through `open_wave_with_opener()`, so the links start working and the `wave_open` in-app notices are written exactly as for a manual open.
- `pnpm job:waves` (`scripts/job-waves.ts`, `lib/waves/job.ts`), modeled on `job:push` and `job:reminders`, with the same `--now=` flag. `pnpm job:reminders` also runs it. There is still no hosted cron: something has to run the job on a schedule.

## Decisions in this change

1. **Idempotent:** only scheduled waves are picked, each row is locked (`skip locked`) and re-checked, and an open wave returns `already_open` without writing. Waitlist notices stay once per person per wave (`notified_at`).
2. **Block rule:** with no admin pressing the button, "the admin who opens" is the admin who created the wave.
3. **Creator no longer an admin:** the job leaves that wave scheduled so an admin can open it by hand.
4. **Daily limit kept:** at most 3 waves open per community per rolling 24 hours, counting manual opens. A due wave over the limit stays scheduled and opens on a later run.
5. **No open date:** a scheduled wave without `opens_at` is never opened by the job. Closed waves are never reopened.
6. Admins can still open a wave by hand, before or after its date.

## Tests

- pgTAP `supabase/tests/waves_auto_open_test.sql` (28 assertions, slugs `faro-test-018-auto`, `faro-test-018-auto-b`): privileges, not-yet-due, due, notices and the block rule, idempotency, manual open, daily limit, former-admin creator, another community.
- Unit `lib/waves/job.test.ts` (3 cases).
- Existing `supabase/tests/waves_test.sql` still passes (88 assertions).
