# Ticket P0G-11 — invite limits per month

**Status:** in review
**Branch:** `feat/invite-limits`
**Spec:** 3.5 roles and permissions, "full action matrix" row "invite people" (`member`: personal link, 5 per month; `trusted_host`: personal link, 20 per month; `organizer`/`admin`: unlimited)

## Scope

- `memberships.joined_via_invite_id` (nullable FK to `invites.id`) records which link produced a join, so it can be attributed back to its inviter. `join_public_community()` (ticket 017, no invite code) always leaves it null and is never subject to the cap - there is no inviter to cap.
- `communities.invite_limits_enabled boolean not null default true`: a per-community toggle that can turn enforcement off entirely. Faro is exempted (`supabase/seed.sql` sets it `false` there).
- `lib/policy/invites.ts`'s `monthlyInviteLimit(role)` is the one source of truth for the matrix (member 5, trusted_host 20, organizer/admin unlimited) on the TS side; `public.monthly_invite_limit(role)` mirrors it in SQL, since the database is the real authority and has no access to the TS module.
- `public.count_monthly_invite_joins(community_id, inviter_id, at)` counts **distinct people who joined** (new memberships, not links created - one link can be reused up to `max_uses` times) through any of that inviter's links, in the calendar month containing `at`, read in **the community's own time zone** (`communities.time_zone`), not UTC.
- `redeem_invite()` (`create or replace`, same signature) now checks the invite's own creator's monthly cap, only when the caller isn't already a member (re-redeeming an existing membership is still a no-op, never capped, never counted) and only while `invite_limits_enabled` is on. At the cap, the join is refused with a new `invite_preview_reason` value, `inviter_capped`, and the new membership otherwise records `joined_via_invite_id`.
- `get_invite_preview()` is unchanged - the cap is checked only at redemption (the actual join), not at the "te invitaron a X" preview, per the task.
- `get_monthly_invite_quota(community_id)` (new, member-callable): the signed-in member's own `{ enabled, monthly_limit, used, remaining }` for the invites page - "te quedan N invitaciones este mes" (`app/c/[slug]/invites/page.tsx`, `lib/invites/service.ts`'s `getMonthlyInviteQuota()`, rendered via `lib/policy/invites.ts`'s `inviteQuotaMessage()`).
- `set_invite_limits_enabled(community_id, enabled)` (new, admin-only, same shape as ticket 026's `set_trusted_host_promotion`): the ajustes toggle, wired through `lib/panel/service.ts` and a new `app/c/[slug]/panel/ajustes/page.tsx` section, gated by `canEditSettings()` like every other admin-only setting.
- `lib/auth/service.ts`'s `inviteFailureLocation()` routes the new `inviter_capped` reason to `/onboarding?error=invite_capped` instead of the generic `invite_invalid` route, so the invitee sees a message that doesn't blame them ("quien te invitó ya usó sus invitaciones de este mes..."). `app/onboarding/page.tsx` now actually renders `?error=` (it silently ignored it before - every existing reason benefits from this fix too, not just this one). `lib/waves/actions.ts`'s `joinWithInviteAction()` (the signed-in "sumarme" path) gets the same specific message on `/invite/[code]`.

## Acceptance criteria

- `supabase/tests/invite_limits_test.sql` (27 assertions): counting (two links from the same inviter count together, another inviter's links don't), the calendar-month boundary in the community's own time zone in both directions (Mendoza UTC-3 and Kiritimati UTC+14), cap enforcement (member's 5th succeeds/6th refused, trusted host's 20th/21st, organizer/admin never capped despite many prior joins, the quota numbers at the cap), the toggle disabling enforcement, `join_public_community()` leaving `joined_via_invite_id` null, and grants on the new functions.
- `lib/policy/invites.test.ts` and `lib/auth/service.test.ts` (Vitest): the pure limit-by-role function, the remaining-count math (never negative, null stays unlimited), the quota toggle, and `inviteFailureLocation()`'s new route.
- `e2e/invite-limits.spec.ts` (Playwright, 2 cases): the remaining counter shows and decrements as people join through a member's own link; a capped member's link refuses a new join with the clear, non-blaming message.
