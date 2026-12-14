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

-- Proponer scroll (PR 2): invented venues for the suggestion deck, the same
-- list as lib/suggestions/seed/venues.json. Every name ends in "(demo)"; no
-- real business, address, coordinates or photo. Local and preview only.
insert into public.venues (source, source_ref, name, neighborhood, city, categories, photo_color, capacity_hint, licence) values
  ('seed', 'v01', 'La Mesa Larga (demo)', 'Quinta Sección', 'Mendoza', array['restaurante'], '#6b3a2e', 40, '{"fictional": true}'::jsonb),
  ('seed', 'v02', 'Cantina del Canal (demo)', 'Sexta Sección', 'Mendoza', array['restaurante', 'bar'], '#5a4632', 60, '{"fictional": true}'::jsonb),
  ('seed', 'v03', 'Bodegón Inventado (demo)', 'Dorrego', 'Mendoza', array['restaurante'], '#4e3b2a', 30, '{"fictional": true}'::jsonb),
  ('seed', 'v04', 'Vinoteca Piedra Bola (demo)', 'Quinta Sección', 'Mendoza', array['vinoteca'], '#5b1f2b', 12, '{"fictional": true}'::jsonb),
  ('seed', 'v05', 'Cava Tres Hojas (demo)', 'Chacras de Coria', 'Mendoza', array['vinoteca', 'restaurante'], '#4a1c25', 20, '{"fictional": true}'::jsonb),
  ('seed', 'v06', 'Café de la Acequia (demo)', 'Cuarta Sección', 'Mendoza', array['cafe'], '#7a5a3c', 25, '{"fictional": true}'::jsonb),
  ('seed', 'v07', 'Café Mañanero (demo)', 'Godoy Cruz centro', 'Mendoza', array['cafe', 'libreria'], '#8a6a46', 18, '{"fictional": true}'::jsonb),
  ('seed', 'v08', 'Librería Hoja Seca (demo)', 'Microcentro', 'Mendoza', array['libreria', 'cafe'], '#3f4a3a', 15, '{"fictional": true}'::jsonb),
  ('seed', 'v09', 'Bar Zonda Manso (demo)', 'Arístides', 'Mendoza', array['bar'], '#2f2a40', 50, '{"fictional": true}'::jsonb),
  ('seed', 'v10', 'Bar La Pulpería Nueva (demo)', 'Sexta Sección', 'Mendoza', array['bar'], '#3a2f2a', 45, '{"fictional": true}'::jsonb),
  ('seed', 'v11', 'Parque Ejemplo Norte (demo)', 'Parque Central', 'Mendoza', array['parque'], '#2f4a33', null, '{"fictional": true}'::jsonb),
  ('seed', 'v12', 'Plaza de los Álamos (demo)', 'Chacras de Coria', 'Mendoza', array['parque'], '#36503a', null, '{"fictional": true}'::jsonb),
  ('seed', 'v13', 'Cerrito del Mirador (demo)', 'Papagayos', 'Mendoza', array['parque'], '#4a5236', null, '{"fictional": true}'::jsonb),
  ('seed', 'v14', 'Cowork Galpón Ocho (demo)', 'Bombal', 'Mendoza', array['cowork'], '#2c3a48', 30, '{"fictional": true}'::jsonb),
  ('seed', 'v15', 'Cowork Patio Andino (demo)', 'Microcentro', 'Mendoza', array['cowork'], '#33404d', 20, '{"fictional": true}'::jsonb),
  ('seed', 'v16', 'Centro Cultural La Nave Chica (demo)', 'Ciudad', 'Mendoza', array['centro_cultural'], '#44333f', 80, '{"fictional": true}'::jsonb),
  ('seed', 'v17', 'Sala Abierta Pocito (demo)', 'Godoy Cruz', 'Mendoza', array['centro_cultural', 'bar'], '#3b2e3a', 60, '{"fictional": true}'::jsonb),
  ('seed', 'v18', 'Bodega Ejemplo del Valle (demo)', 'Luján de Cuyo', 'Mendoza', array['bodega'], '#5b1f2b', 40, '{"fictional": true}'::jsonb),
  ('seed', 'v19', 'Plaza del Ensayo (demo)', 'Quinta Sección', 'Mendoza', array['plaza'], '#36503a', null, '{"fictional": true}'::jsonb)
on conflict (source, source_ref) do update
  set name = excluded.name,
      neighborhood = excluded.neighborhood,
      categories = excluded.categories,
      photo_color = excluded.photo_color,
      capacity_hint = excluded.capacity_hint,
      licence = excluded.licence;
