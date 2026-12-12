-- Ticket 004: onboarding progress, city, and the socials feed nudge.
--
-- Handles, their visibility toggles, the scout switch, agent_summary and
-- preferences already exist on profile_private from ticket 002. This
-- migration only adds what onboarding itself needs to track:
--   - city: the profile completion meter's "city" item. zones (ticket 002)
--     stays the optional free-text barrio/neighborhood, kept separate.
--   - onboarding_step / onboarding_completed_at: which screen to resume at,
--     and the flag ticket 004's gating reads to send a member to
--     onboarding or to the app.
--   - socials_nudge_dismissed_at: the feed nudge's per-member dismissal.
--
-- Everything here is owner-only bookkeeping, so it lives in profile_private
-- and is already covered by ticket 002's RLS ("select own row" / "update
-- own row") - those policies are row-level, not column-level, so new
-- columns need no new policy.

alter table public.profile_private
  add column city text,
  add column onboarding_step text not null default 'interests',
  add column onboarding_completed_at timestamptz,
  add column socials_nudge_dismissed_at timestamptz;

alter table public.profile_private
  add constraint profile_private_onboarding_step_check
  check (onboarding_step in ('interests', 'city', 'availability', 'socials', 'agent', 'done'));
