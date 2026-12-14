# Ticket P0G-12 — community export for admins

**Status:** in review
**Branch:** `feat/community-export`
**Spec:** 3.5 action matrix ("export data: Admin: Full community export"); 3.17 ("exports as CSV")

## Scope

- Three admin-only CSV downloads from panel > ajustes: members (name, email, role, join date, status), attendance (plan, date, member, RSVP status, checked in) and feedback (plan, date, rating, comment, author).
- Admin-only, organizers excluded (`canExportCommunity()`, `lib/policy/panel.ts` - same rule as `canEditSettings()`). The ajustes section is only rendered for an admin.
- Two independent checks, neither trusting the other: `app/c/[slug]/panel/export/[kind]/route.ts` re-verifies the signed-in caller is an admin of that exact community before calling anything, and each SQL function (`get_community_export_members/attendance/feedback`, migration `20261214110001`) re-checks `is_community_admin()` itself, same shape as every other ticket 023 panel RPC. Emails come from `auth.users`, reachable only through those functions (never a plain select, same reasoning as `get_pending_notification_emails()`).
- CSV escaping and the formula-injection guard live in `lib/communities/csv.ts` (`csvCell`/`toCsv`), unit tested on their own; `lib/communities/export.ts` turns each RPC's rows into a CSV string.
- Removed members still show up in the members export (name, email, status "removido") since an admin reasonably wants a full roster, but their role and join date are gone - `remove_member()` deletes the membership row itself, so there is nothing left to report for those two columns.

## Feedback stays anonymous

Ticket 009's `get_feedback_aggregate()` is explicit that "feedback is anonymous to the host, not a public rating," even for whoever manages the event. This export keeps that rule rather than carving out an admin exception: `get_community_export_feedback()` never selects or joins the feedback author's identity at all (not `user_id`, not a name) - there is no column to accidentally expose. The CSV's "autor" column is filled in TypeScript with a fixed `"anónimo"` label, not a database value, so the column exists (as asked) without ever being backed by real identity data.

## Decisions

- Route shape: `GET /c/[slug]/panel/export/[kind]/route.ts` (`kind` = `members` | `attendance` | `feedback`), a plain download next to the rest of the panel rather than a new `/api/c/...` tree (no such tree exists yet) - same reasoning as `app/profile/export/route.ts`'s "mis datos" download being a route handler, not a Server Action, so it can set `content-disposition`.
- Status values for the members export are `activo` / `suspendido` / `removido` (not English), matching the rest of the app's Spanish-lowercase data values (`ReportStatus`, `AccessMode`).
- Attendance counts every RSVP row (going, maybe, waitlist, not_going, cancelled), not just "going" - an admin auditing attendance wants to see who backed out too, not just who showed up.

## Acceptance criteria

- `lib/communities/csv.test.ts`: comma/quote/newline escaping, the `=`/`+`/`-`/`@` formula-injection guard (including a legitimate negative number, which is still guarded on purpose).
- `lib/policy/panel.test.ts`: `canExportCommunity()` is admin-only.
- `supabase/tests/community_export_test.sql`: grants (`anon` cannot, `authenticated` can - the functions check admin inside), a plain member/organizer/admin-of-another-community/signed-out caller all refused, an admin reads the real email and the right statuses, and the feedback function's return type has no column that could identify the author.
- `e2e/community-export.spec.ts`: an admin sees and downloads all three CSVs from ajustes (checking the header row and the filename); an organizer sees no export section and no links; hitting the route directly returns 403 for a non-admin member and 401 signed out.
