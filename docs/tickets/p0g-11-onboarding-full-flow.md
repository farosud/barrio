# Ticket P0G-11 — the rest of onboarding (spec 3.2)

**Status:** in review
**Branch:** `feat/onboarding-full`
**Spec:** 3.2 (onboarding - the 9-screen question table, the agent prompt step, the review card, "3 first-week picks")

## Scope

Ticket 004 shipped 5 of spec 3.2's 9 one-question screens, matching Emi's clickable demo rather than the full spec table (`docs/STATUS.md`'s "P0 gaps (13 Dec)" row for onboarding). This ticket adds the rest, without touching how any of the original 5 behave or what they save:

- **The missing question screens**, one question per screen, same as before: `name` (¿cómo te dicen?), `status` (¿en qué andás hoy?), `goals` (¿qué querés empujar este año? - multi-select chips, kept as `profiles.goal_tags`, separate from the pre-existing free-text `profiles.goals` field the profile page already edits), `format` (¿cómo te gustan los planes? - group size and energy, `profile_private.plan_group_size`/`plan_energy`) and `organize` (¿hay algo que te gustaría organizar vos? - optional free text, `profile_private.organize_note`, capped at 1000 chars).
- **The review card** (`/onboarding/review`, "esto entendimos de vos"): every saved answer as its own removable chip, grouped by screen with an "editar" link back to that screen (already prefilled - no separate edit UI needed). Tapping a chip removes just that answer (`removeOnboardingAnswer()` in `lib/profile/service.ts`); nothing here is destructive to the rest of the member's data.
- **3 first-week picks** (`/onboarding/picks`): the top 3 of the member's own already-ranked weekly feed (`lib/feed/service.ts`'s `listWeeklyFeed()` - the exact same ranking "esta semana en {comunidad}" uses, including ticket 008's popularity fallback for a member who skipped every earlier screen). Each pick has "voy" (a real `going` RSVP, same write path as the feed's own RSVP buttons) or "ahora no" (a local-only skip - no server record of "not interested in this one plan"). A member with no plans this week, or no community yet, gets an empty state and can still finish.
- The agent-paste step (screen 8, already built by ticket 004) now continues to screen 9 ("organize") instead of ending onboarding - onboarding now ends after the picks screen.

## Explicitly out of scope (per instructions)

- **Voice input.** Spec 3.2 mentions it; not built here, same as ticket 004's own "out of scope" line.
- Reordering or trimming the shipped 5 screens' own internal behavior - only their position in the overall sequence changed (see "Decisions" below).
- Extending `/profile` to edit the 5 new fields (life_status, goal_tags, plan_group_size, plan_energy, organize_note). The review card already covers "edit or remove" for the whole onboarding flow; adding these to the profile page is a natural follow-up but is out of scope for this ticket to keep the diff focused.
- The named-entity and small-model PII passes (ticket 004's own "after P0a" line) - unaffected either way, since this ticket added no new free-text paste surface besides the existing agent-paste step.

## Decisions

- **One step order, one array.** `lib/onboarding/steps.ts`'s `ONBOARDING_STEPS` is the single ordered list the whole flow walks (`nextStep`/`previousStep`/`stepNumber`). The original 5 (`interests`, `city`, `availability`, `socials`, `agent`) keep their exact relative order from ticket 004 - `city` is still right before `availability`, `agent` is still right after `socials` - so a member already mid-onboarding on this branch's predecessor resumes at the same screen after this migration. The 5 new question screens were placed in spec order around them: `name`, `status` (before `interests`), `goals`, `format` (between `interests` and `city`), and `organize` (right after `agent`, screen 9's actual position). `review` and `picks` follow after `organize`. Trimming or reordering later is a one-line change to this one array - nothing else branches on step order.
- **Additive migration only** (`20261214130001_p0g11_onboarding_full.sql`): every new column is nullable (or defaults to `'{}'`, same convention as `profiles.interests`), and `profile_private.onboarding_step`'s check constraint is widened, never narrowed - every value ticket 004 could have written is still valid. Only the column's `DEFAULT` moves from `'interests'` to `'name'`, and only for rows created after this migration; no existing row's `onboarding_step` is touched. Checked by a pgTAP case that the pre-existing `'interests'` value still works after the migration.
- **New explicit answers never share a column with the agent-derived guess.** `profile_private.preferences` (ticket 004, populated by parsing an agent paste) stays exactly as it was; the new `format` screen's explicit group-size/energy answer gets its own two columns. This mirrors ticket 004's own decision that "re-running the agent prompt replaces the agent summary, never the explicit answers."
- **goal_tags vs. goals.** The profile page's existing free-text "qué buscás en barrio" field (`profiles.goals`) is untouched; the new screen's multi-select chips are `profiles.goal_tags`, a separate column, so neither field's meaning changes under the other.
- **No new SQL function.** Every write here is a plain owner-scoped `update` through ticket 002's existing "update own row" RLS policy on `profiles`/`profile_private` (row-level, not column-level, so the new columns needed no new policy). No SECURITY DEFINER function was added, so `supabase/tests/security_grants_members_test.sql`, `security_grants_anon_test.sql` and `job_function_hardening_test.sql` needed no changes.
- **"ahora no" on a pick is local-only.** Onboarding doesn't need a server record of a plan the member glanced at and skipped on their very first screen - RSVP state for a pick they do say "voy" to is the real `rsvps` row (`lib/rsvp/actions.ts`'s existing `rsvpAction`), identical to RSVPing from the feed itself.

## Acceptance criteria

- Every one of spec 3.2's 9 questions has its own screen; "one question per screen" holds for every new screen too.
- The review card shows every saved answer as a chip; removing a chip saves immediately (no separate "guardar" step) and "editar" returns to the exact screen that collected it, prefilled.
- The picks screen shows up to 3 real plans from the member's own community and week, each rankable by "voy" or skippable by "ahora no"; an RSVP made here is a real, visible RSVP everywhere else in the app.
- A member mid-onboarding on the old 5-screen flow resumes at the same screen after this migration (no destructive change to `onboarding_step`'s meaning for in-flight values).
- The 5 shipped-in-ticket-004 screens are otherwise unchanged: same fields, same validation, same save behaviour.
- `e2e/onboarding.spec.ts` walks the full flow end to end, including removing a review chip and finishing through the picks screen; `e2e/agent-paste-empty.spec.ts` still passes with the new first step.

## Tests

- Unit: `lib/onboarding/steps.test.ts` (new - the full step order, `nextStep`/`previousStep` across every screen, `stepNumber`'s progress bar math), `lib/onboarding/review.test.ts` (new - chip building and removal-key shape, pure/DB-free), `lib/onboarding/picks.test.ts` (new - the top-3 slice).
- pgTAP: `supabase/tests/onboarding_profile_test.sql` (updated - the new default step, and that an old and a new step name both still validate), `supabase/tests/onboarding_full_test.sql` (new - every new column's check constraint, and that `life_status`/`goal_tags` are public-within-community while `plan_group_size`/`plan_energy`/`organize_note` stay owner-only, same as ticket 002's existing profile privacy split).
- e2e: `e2e/onboarding.spec.ts` (rewritten - every screen, including a chip removal on the review card and the picks screen), `e2e/agent-paste-empty.spec.ts` (one line: the first default step is now `name`, not `interests`). Added `completeOnboarding()` to `e2e/helpers.ts` for any future spec that needs a fully onboarded member and isn't testing onboarding itself - no existing spec currently needs it, since every other spec reaches the parts of the app it tests by direct navigation rather than by finishing onboarding first (checked: `grep -rn "joinFaroAndVerify" e2e` shows every other spec stops at `/onboarding` and navigates straight to the screen under test).

## Verified

`pnpm install`, `pnpm typecheck`, `pnpm lint` (one pre-existing, unrelated `<img>` warning in `propose-form.tsx`), `pnpm test` (803 passed), `pnpm build`, `pnpm db:start`, `pnpm db:reset`, `pnpm test:db` (1183 pgTAP assertions across 52 files + 24 integration tests, all passing), `pnpm test:e2e -- e2e/onboarding.spec.ts e2e/agent-paste-empty.spec.ts` and the full `pnpm test:e2e` (57 passed) on a freshly reset database.
