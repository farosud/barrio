-- Loaded by `pnpm db:reset`. Seeds Faro, the launch community (ticket 005),
-- with DUMMY DATA ONLY: every member below is invented for local
-- development, with a made-up name and an @example.test address (the
-- reserved test TLD from RFC 2606 - never a real inbox). Never put a real
-- Faro member's name, email or any other real data in this file.
--
-- Runs as the seed script's own role (superuser via `supabase db reset`),
-- so it inserts directly into auth.users/communities/memberships/invites
-- rather than going through the member-facing RPCs - same approach as
-- supabase/migrations/20261212210009_test_helpers.sql, whose
-- test_helpers.create_user() this file reuses to create each dummy auth
-- user (and the matching public.users/profiles/... rows via the
-- on_auth_user_created trigger).

do $$
declare
  faro_id uuid;
  admin_id uuid;
  organizer_id uuid;
  host_id uuid;
  member1_id uuid;
  member2_id uuid;
  member3_id uuid;
begin
  insert into public.communities (slug, name, time_zone, locale, access_mode)
  values ('faro', 'Faro', 'America/Argentina/Mendoza', 'es-AR', 'invite_only')
  returning id into faro_id;

  -- Emi, 13 Dec 2026: Faro uses manual trusted-host promotion (ticket 026).
  -- Only Faro: the default for every other community stays 'auto'.
  update public.communities set trusted_host_promotion = 'manual' where id = faro_id;

  -- P0 gap (spec 3.5): Faro is explicitly exempted from the monthly invite
  -- caps - every other community keeps the default (on).
  update public.communities set invite_limits_enabled = false where id = faro_id;

  -- Dummy members, one per fixed role.
  admin_id := test_helpers.create_user('dummy-admin');
  organizer_id := test_helpers.create_user('dummy-organizer');
  host_id := test_helpers.create_user('dummy-host');
  member1_id := test_helpers.create_user('dummy-member-uno');
  member2_id := test_helpers.create_user('dummy-member-dos');
  member3_id := test_helpers.create_user('dummy-member-tres');

  update public.profiles set display_name = 'Admin Demo' where user_id = admin_id;
  update public.profiles set display_name = 'Organizadora Demo' where user_id = organizer_id;
  update public.profiles set display_name = 'Host Demo' where user_id = host_id;
  update public.profiles set display_name = 'Miembro Demo Uno', interests = array['emprender'] where user_id = member1_id;
  update public.profiles set display_name = 'Miembro Demo Dos', interests = array['cenas con gente nueva'] where user_id = member2_id;
  update public.profiles set display_name = 'Miembro Demo Tres' where user_id = member3_id;

  -- Ticket 012: dummy member3 opts out of scout suggestions, so e2e/manual
  -- testing has a deterministic "never suggested, never invited" case
  -- alongside member1/member2's deterministic interest-based matches.
  update public.profile_private set scout_suggestions_enabled = false where user_id = member3_id;

  insert into public.memberships (community_id, user_id, role) values
    (faro_id, admin_id, 'admin'),
    (faro_id, organizer_id, 'organizer'),
    (faro_id, host_id, 'trusted_host'),
    (faro_id, member1_id, 'member'),
    (faro_id, member2_id, 'member'),
    (faro_id, member3_id, 'member');

  -- Dummy invites covering every case the invite landing/redemption needs
  -- to handle - not a real invite link anyone should use.
  insert into public.invites (community_id, created_by, code) values
    (faro_id, organizer_id, 'FARO-DEMO-VALID');

  insert into public.invites (community_id, created_by, code, expires_at) values
    (faro_id, organizer_id, 'FARO-DEMO-EXPIRED', now() - interval '1 day');

  insert into public.invites (community_id, created_by, code, max_uses, use_count) values
    (faro_id, admin_id, 'FARO-DEMO-MAXED', 1, 1);

  insert into public.invites (community_id, created_by, code, revoked_at) values
    (faro_id, admin_id, 'FARO-DEMO-REVOKED', now());
end $$;
