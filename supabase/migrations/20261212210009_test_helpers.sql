-- Ticket 002: seed helpers for RLS tests (pnpm test:db, supabase/tests/).
--
-- Lives in its own schema, not `public`, and is never added to
-- api.schemas in supabase/config.jsonc, so it is only reachable over a
-- direct Postgres connection (what `supabase test db` and `psql` use) and
-- never over the PostgREST API.

create schema if not exists test_helpers;

-- Creates a confirmed auth user and returns its id. The on_auth_user_created
-- trigger (20261212210002_users_profiles.sql) creates the matching
-- public.users/profiles/profile_private/preferences rows.
create function test_helpers.create_user(label text default 'test')
returns uuid
language plpgsql
as $$
declare
  new_id uuid := gen_random_uuid();
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at
  ) values (
    '00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated',
    label || '+' || new_id || '@example.test', '',
    now(), '{}'::jsonb, '{}'::jsonb,
    now(), now()
  );
  return new_id;
end;
$$;

create function test_helpers.create_community(community_slug text, community_name text default null)
returns uuid
language sql
as $$
  insert into public.communities (slug, name)
  values (community_slug, coalesce(community_name, community_slug))
  returning id;
$$;

create function test_helpers.add_membership(target_community_id uuid, target_user_id uuid, member_role public.member_role default 'member')
returns void
language sql
as $$
  insert into public.memberships (community_id, user_id, role)
  values (target_community_id, target_user_id, member_role);
$$;

-- Makes subsequent statements in the current transaction run as `user_id`
-- would through PostgREST: role `authenticated`, auth.uid() = user_id. Only
-- lasts for the pgTAP test's BEGIN/ROLLBACK transaction (set local).
create procedure test_helpers.authenticate_as(user_id uuid)
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', user_id::text, true);
  set local role authenticated;
end;
$$;

-- Drops back to the unrestricted role the test connects as (postgres),
-- bypassing RLS again - used between `authenticate_as` calls so one
-- fixture's setup doesn't run under the previous user's restrictions.
create procedure test_helpers.clear_authentication()
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  reset role;
end;
$$;

-- Tests call authenticate_as()/clear_authentication() while already running
-- as `authenticated`, so that role needs access to this schema too.
grant usage on schema test_helpers to authenticated;
grant execute on all procedures in schema test_helpers to authenticated;
