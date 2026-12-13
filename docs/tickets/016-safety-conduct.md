# Ticket 016 — Code of conduct, report a person, my reports (P0a gap)

**Status:** PR opened from `ticket/014-016-safety-conduct` (built together with ticket 014, which this ticket depends on). Not merged.  
**Branch:** `ticket/014-016-safety-conduct`  
**Depends on:** ticket 010 (report and block land there); ticket 014  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Already covered by ticket 010

- `reports` table, `target_type` check, `community_id`, "reports read within managed community" (organizers/admins) and "reports read own reports" (reporter) policies.
- `reportEventAction`/`reportUserAction` (`lib/events/reports.ts`) and the "reportar este plan"/"reportar o bloquear a quien organiza" entry points on the event page.
- Confidentiality was already correct: there never was a read policy letting the reported person see a report about themself - confirmed with a new pgTAP assertion rather than a new policy.

## Gaps this PR closes

- No code of conduct page or content anywhere. Added `/conducta` (es-AR, invented template text, no real legal claims), linked from sign-up, the invite landing and the profile.
- No acceptance tracking. Added `users.conduct_accepted_at`/`conduct_version` (set from sign-up's own metadata, same mechanism as the existing age-gate checkbox) and `memberships.conduct_accepted_at` (carried onto a new membership by `redeem_invite()`). A new sign-up cannot submit the form without checking the conduct box (`meetsConductRequirement`, mirrors `meetsAgeRequirement`).
- **Existing members (seeded dummy data, and anyone who signed up before this ticket):** there is no acceptance to carry forward for them. Decision: `app/page.tsx` and `app/onboarding/page.tsx` (the two routes every sign-in/visit already passes through) redirect a member with no `conduct_accepted_at` to `/conducta?next=...` before letting them continue; accepting there calls `accept_conduct()`, which stamps the member-level record **and backfills every membership row that doesn't have one yet** - so a member who joined before this ticket doesn't have to "join" again to be covered. This never fires for a brand new sign-up, since they already accepted at sign-up itself.
- Report categories were ad hoc and inconsistent with this ticket's exact list. Unified into `lib/safety/report-reasons.ts` (unsafe/harassment/misleading_plan/spam/other) plus a matching `reports_reason_check` CHECK constraint; the one pre-existing pgTAP fixture using the old `'inapropiado'` value was updated to `'harassment'`.
- Report a person was host-line only. Added `reportPersonAction`/`ReportPersonForm` (`lib/safety/reports.ts`, `components/safety/report-person-form.tsx`) with an optional "también bloquear" checkbox (calls `block_user()`, ticket 014), used from the new attendee list and the new member profile page (`/c/[slug]/members/[userId]`) - the host line keeps its own existing form.
- No `reports.status`. Added the column (`recibido`/`en_revision`/`resuelto`, default `recibido`) and `set_report_status()` (organizer/admin of the report's own community only) - no queue UI, that is ticket 023.
- No "mis reportes". Added `/profile/reports`, linked from the profile.

## Goal

Finish the P0a safety basics: a code of conduct members accept, reporting a person as well as an event, and a list of the member's own reports.

## Scope

- Code of conduct page in es-AR (template text, invented by us) linked from sign-up, the invite landing and the profile. Accepting it at sign-up and on joining a community is recorded with a timestamp.
- Report a person (mockup 17) with the same categories as event reports: unsafe, harassment, misleading plan, spam, other; optional text; option to block (uses ticket 014).
- "mis reportes" shows the member's reports and their status.
- Check what ticket 010 shipped first and only add what is missing.

## Out of scope

- Reports queue for organizers (ticket 023).
- Emergency info and in-event help button (later).

## Acceptance criteria

- A new member cannot finish sign-up without accepting the code of conduct.
- A member can report another person; the report is confidential and visible to organizers only.
- The reporter sees their report in "mis reportes".

## Tests

- pgTAP (slugs `faro-test-016`/`faro-test-016b`): `conduct_test.sql` - sign-up metadata stamps acceptance, `accept_conduct()`'s retroactive stamp + membership backfill (and that it never overwrites an existing one), `redeem_invite()` carrying acceptance onto a new membership. `report_person_test.sql` - the unified category CHECK constraint, a report readable by the reporter and that community's organizers/admins only (never the reported person or another member), `set_report_status()` organizer/admin-only.
- Unit: `meetsConductRequirement` (`lib/policy/account.test.ts`), the unified category list (`lib/safety/report-reasons.test.ts`).
- e2e: `e2e/conduct.spec.ts` (a legacy member with no acceptance is gated at `/conducta` on their next visit, accepts, continues); `e2e/safety.spec.ts` (report a person, see it in mis reportes); every other e2e spec now accepts the conduct checkbox at sign-up via the shared `joinFaroAndVerify()` helper.

## Spec references

- Section 3.16 (safety and trust), mockup 17.
