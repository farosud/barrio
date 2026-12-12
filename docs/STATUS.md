# Status

All times America/Mendoza.

## Shipped

- Ticket 000 — Repo setup: agent docs, CI, brief, P0a tickets 001 to 011. Merged to `main`.
- Ticket 001 — Bootstrap: Next.js app, design tokens, CI. Merged to `main`.

## In review

- Ticket 002 — Schema, row level security and policy module. Branch `ticket/002-schema-policy`. Not merged.
  - Local Supabase (CLI as a devDependency, Docker stack) with migrations for every P0a entity: users, profiles (public-within-community fields) and profile_private (owner-only: zones, availability, agent summary/preferences, scout switch, raw social handles), preferences, communities, memberships, invites, events (location_type, max_people 1-9999, audience, repeat_weekly/repeat_group_id), event_online_links, event_cohosts, event_invites, event_sources, approvals, rsvps, feedback, reports, blocks, notifications.
  - Row level security on every table. `online_url` lives in its own RLS-protected table, readable only by a "going" RSVP, the host, a co-host or an organizer/admin. Social handles are private by default and exposed to other members only through `get_visible_social_links()`, gated by each handle's own visibility toggle. Blocks hide profiles both ways.
  - `lib/policy`: the fixed P0a event permission matrix and visibility checks, unit tested (`pnpm test`, no Docker).
  - `pnpm db:start` / `pnpm db:reset` (local Supabase) and `pnpm test:db` (pgTAP RLS tests against the running stack, 6 files / 32 assertions). New CI job `db` runs start, reset and test:db; the existing `ci` job (typecheck, lint, test, build) stays Docker-free.
  - Matrix check (13 Dec 2026): `lib/policy` now matches spec section 3.5 cell by cell (paid: member suggest only, trusted host needs approval, organizer and admin publish; trip: member suggest only; home and trip need the safety checklist). `group_call` and `podcast_live` are not in spec 3.5 and follow Emi's 12 Dec decision (ticket 006). Paid ticket sales stay P2.

- Ticket 003 — Auth and invite landing. Branch `ticket/003-auth`, stacked on `ticket/002-schema-policy`. Not merged.
  - Welcome, sign-up, sign-in, verify, forgot/reset password, invite landing (`/invite/[code]`) and an onboarding placeholder, all local Supabase Auth: email/password (min 10 chars) and an optional Google OAuth button.
  - Email verification is our own flag (`users.email_verified_at`), separate from Supabase Auth's own confirmation: GoTrue's "confirm before sign-in" setting is all-or-nothing (autoconfirm with no email, or block sign-in - and browsing - entirely), neither of which fits "unverified accounts can browse but can't RSVP or propose." So sign-up signs the member in immediately, and a 6-digit code / magic link (`supabase.auth.signInWithOtp`, 15 minutes, local Mailpit) sets our own flag when confirmed. `lib/policy` (`canRsvp`, `getEffectiveEventPermission`) gates on it; tickets 006/008 must call these, and add their own RLS insert policies, when they build the actual RSVP/propose writes (none exist yet).
  - Invites: a prospective member has no session yet, so two security-definer SQL functions are the only path in - `get_invite_preview` (anon-callable, just enough to show "te invitaron a X" or the error) and `redeem_invite` (authenticated only, the only way a membership row gets created from a code). An expired/invalid/revoked/maxed-out code always shows "pedile un link nuevo a quien te invitó".
  - Wrong password and "no such account" return the identical neutral message (verified at the raw Supabase Auth API level, not just in our own copy).
  - Google OAuth is off by default (`supabase/config.jsonc` → `auth.external.google.enabled: false`, no Google project created). The "seguir con Google" button and the provider both read `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` (`.env.local` only, never committed). **For Emi:** to turn Google on locally, create your own Google Cloud OAuth 2.0 client (authorized redirect URI `http://127.0.0.1:54321/auth/v1/callback`, authorized origin `http://127.0.0.1:3000`), put the client ID/secret in `.env.local`, and flip `enabled` to `true` in `supabase/config.jsonc`.
  - Open decision for Emi: GoTrue only exposes one shared expiry for every email OTP/link (verification, recovery, magic link) - `otp_expiry` is set to 900s (15 min), which satisfies the verification requirement but makes the password-reset link expire in 15 min instead of the spec's 30. A 30-min reset would need a bespoke token table/flow instead of Supabase's built-in recovery email; flag if that's worth building.
  - Tests: `lib/policy` unit tests (account/verification rules) plus `pgTAP` (invite redemption, `users` columns/RLS - 2 new files, 15 assertions) and a new integration suite hitting the real local Auth API + Mailpit (`lib/auth/service.integration.test.ts`, 6 cases: sign-up session, code verification, wrong code, neutral sign-in error, invite join, expired invite). Both now run under `pnpm test:db` (`scripts/test-integration.mjs` reads the stack's own URL/keys from `supabase status -o env` at runtime). Manually walked the whole flow in a real browser too (sign-up → Mailpit code → onboarding; wrong password; forgot-password).

- Ticket 005 — Faro seed, invites, roles and fixed permissions. Branch `ticket/005-faro-roles`, stacked on `ticket/003-auth`. Not merged.
  - `supabase/seed.sql` seeds Faro (slug `faro`, invite-only, `America/Argentina/Mendoza`, `es-AR`) on every `pnpm db:reset`, with DUMMY DATA ONLY: six invented `@example.test` members (one per fixed role, plus two plain members) and four invites covering valid, expired, maxed-out and revoked. No real Faro member data anywhere in the repo.
  - Invites: new security-definer SQL functions `create_invite`, `revoke_invite` and `rotate_invite_link` (`supabase/migrations/20261212230002_005_invite_management.sql`), alongside ticket 003's `get_invite_preview`/`redeem_invite`. **Decision:** any member can create and manage their own invite link - the ticket 002 RLS read policy ("visible to whoever created the invite") only makes sense if creating one isn't organizer/admin-only. Organizers and admins can additionally revoke or rotate *any* invite in their community. Rotating revokes the old code and issues a new one with the same limits; it never touches `memberships`, so existing members keep access. TS service layer in `lib/invites/` (`service.ts`, `actions.ts`) plus a small invites screen at `/c/[slug]/invites` (generate, copy, revoke, rotate).
  - Roles: `change_member_role(community, target, new_role, reason)` (`supabase/migrations/20261212230001_005_role_changes.sql`) enforces Emi's rules - only an organizer or admin may call it; `can_manage_role()` (mirrors `lib/policy/matrix.ts`'s existing `canManageRole`, unchanged) keeps organizers off the admin role in either direction and blocks promotion to admin; nobody can change their own role; a reason is required; and the last admin of a community can't be demoted (via a new, independently-testable `is_last_admin()` - see the comment on it for why that branch can't currently be reached through `change_member_role()` while the other two rules hold, kept anyway as defense in depth). Every change is logged to a new `role_changes` table (RLS: readable by organizers/admins of that community, no direct client writes - only the function). `lib/policy/role-change.ts` mirrors the same rules in pure TypeScript (`canChangeRole`) with its own unit tests, and `lib/communities/roles.ts` wraps the RPC.
  - Community switcher (mockup 08 idea): `components/communities/community-switcher.tsx`, wired into `/onboarding` and a new placeholder `/c/[slug]` landing page (the real weekly feed is ticket 008).
  - **Deferred (documented, not built):** no dedicated role-management UI screen - the ticket asked for SQL functions, a TS service layer and tests for roles, and UI only where useful for invites specifically. Flag if Emi wants one before ticket 008.
  - Tests: `lib/policy/role-change.test.ts` (pure TS mirror of the SQL role rules) and `lib/invites/service.test.ts` (invite status/url helpers) on `pnpm test`; two new pgTAP files (`role_changes_test.sql` - 21 assertions, `invite_management_test.sql` - 17 assertions) covering the permission matrix, last-admin, cross-community isolation, max uses/expiry/revoke/rotate and `role_changes` RLS; a new `lib/invites/service.integration.test.ts` (5 cases against the real local stack: sign-up → redeem → member role, expired, maxed-out, revoked, and rotate-keeps-existing-members). Renamed the throwaway `'faro'` test fixture slug to `'faro-test'` in the six pre-existing pgTAP files that used it (`community_isolation_test.sql`, `event_fields_test.sql`, `invite_redemption_test.sql`, `online_url_gating_test.sql`, `profiles_privacy_test.sql`, `social_links_visibility_test.sql`), since the real seeded `faro` community now exists in every test run and collides with it otherwise - no behavioral change to those tests.

## Open

- P0a tickets 004 to 011 (see `docs/tickets/`). Ticket 004 can start once tickets 002 and 003 are merged.
- P0b backlog: `docs/tickets/README.md`.

## Decisions

- 12 Dec 2026: kickoff brief approved. P0a first, P0b later; small read-only MCP in P0; local only; `farosud/barrio` private; fixed default permissions; reason line without match %; "repeat weekly" in P0a; one MCP server. Details in `docs/brief.md`.

## Blocked

- None.

- 12 Dec 2026: Emi moved ticket 012 (recommended plan ideas and scout) into P0a after 008, and set scout invites to opt-out by default with a profile switch.
