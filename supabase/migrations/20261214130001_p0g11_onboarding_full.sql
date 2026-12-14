-- P0G-11: the rest of spec section 3.2's onboarding flow. Ticket 004
-- shipped 5 of the 9 one-question screens (Emi's demo); this adds the
-- remaining 4 (name, status, goals, format and organize - 5 screens, since
-- "organize" is screen 9) plus the review card and the first-week picks
-- that follow screen 9.
--
-- Additive only, as instructed - no existing column is dropped, renamed
-- or backfilled, and every new column is nullable (or defaults to an
-- empty array, same convention as `profiles.interests`):
--   - profiles.life_status / profiles.goal_tags: screens 2 and 4. Kept
--     separate from the pre-existing free-text `profiles.goals` (the
--     profile page's "qué buscás en barrio" field) so that field's
--     meaning doesn't change under it.
--   - profile_private.plan_group_size / plan_energy: screen 5 ("¿cómo te
--     gustan los planes?"). Private like the rest of this table's
--     explicit answers (zones, availability), and distinct from the
--     agent-paste-derived `preferences` jsonb - ticket 004's own decision
--     ("re-running the agent prompt replaces the agent summary, never the
--     explicit answers") means an explicit chip answer and an
--     agent-derived guess can never live in the same column.
--   - profile_private.organize_note: screen 9 ("¿hay algo que te
--     gustaría organizar vos?"), capped at 1000 chars.
--   - profile_private.onboarding_step: widened, not narrowed - every
--     value ticket 004 could ever have written ('interests', 'city',
--     'availability', 'socials', 'agent', 'done') stays valid, so a
--     member mid-onboarding before this migration resumes at the exact
--     same screen after it (lib/onboarding/steps.ts kept those five in
--     the same relative order on purpose). Only the column DEFAULT moves
--     from 'interests' to 'name', and only for members created after
--     this migration - no existing row's `onboarding_step` is touched.
--
-- All of this is owner-only bookkeeping on tables ticket 002 already
-- locked down with "select own row" / "update own row" row level
-- security - row-level policies, not column-level, so no RLS change is
-- needed for any of these new columns. No new SQL function, so the
-- SECURITY DEFINER grant allowlists (sec-01) are untouched.

alter table public.profiles
  add column life_status text,
  add column goal_tags text[] not null default '{}';

alter table public.profiles
  add constraint profiles_life_status_check check (
    life_status is null or life_status in (
      'estudiando', 'en relación de dependencia', 'freelance', 'armando algo propio', 'buscando laburo', 'otro'
    )
  );

alter table public.profile_private
  add column plan_group_size text,
  add column plan_energy text,
  add column organize_note text;

alter table public.profile_private
  add constraint profile_private_plan_group_size_check check (plan_group_size is null or plan_group_size in ('chico', 'mediano', 'grande')),
  add constraint profile_private_plan_energy_check check (plan_energy is null or plan_energy in ('tranqui', 'movido')),
  add constraint profile_private_organize_note_check check (organize_note is null or char_length(organize_note) <= 1000);

alter table public.profile_private
  drop constraint profile_private_onboarding_step_check;

alter table public.profile_private
  add constraint profile_private_onboarding_step_check check (onboarding_step in (
    'name', 'status', 'interests', 'goals', 'format', 'city', 'availability', 'socials', 'agent', 'organize',
    'review', 'picks', 'done'
  ));

alter table public.profile_private
  alter column onboarding_step set default 'name';
