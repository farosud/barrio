-- Ticket 011 acceptance criteria: a member only ever sees their own agent
-- tokens, the raw hash is never selectable (not even by the owner),
-- creation/revocation follow RLS, and verify_agent_token() accepts a valid
-- token while rejecting an expired, revoked or unknown one (and bumps
-- last_used_at on success). Uses 'faro-test-011' (not the seeded 'faro' or
-- the shared 'faro-test'/'faro-test-NNN' slugs other tickets' fixtures use).
begin;
select plan(15);

select test_helpers.create_community('faro-test-011') as community_id \gset
select test_helpers.create_user('owner') as owner_id \gset
select test_helpers.create_user('otro') as other_id \gset
select test_helpers.add_membership(:'community_id'::uuid, :'owner_id'::uuid);
select test_helpers.add_membership(:'community_id'::uuid, :'other_id'::uuid);

-- Creation goes through plain RLS (insert own row only) - lib/agent-tokens
-- generates the token/hash/prefix in TypeScript (unit tested) before this.
call test_helpers.authenticate_as(:'owner_id'::uuid);

insert into public.agent_tokens (user_id, name, token_prefix, token_hash, expires_at)
values (:'owner_id'::uuid, 'claude desktop', 'brio_aaaaaaaa', encode(digest('brio_validtoken', 'sha256'), 'hex'), now() + interval '7 days')
returning id as valid_token_id \gset

insert into public.agent_tokens (user_id, name, token_prefix, token_hash, expires_at, revoked_at)
values (:'owner_id'::uuid, 'revoked', 'brio_bbbbbbbb', encode(digest('brio_revokedtoken', 'sha256'), 'hex'), now() + interval '7 days', now())
returning id as revoked_token_id \gset

insert into public.agent_tokens (user_id, name, token_prefix, token_hash, created_at, expires_at)
values (:'owner_id'::uuid, 'expired', 'brio_cccccccc', encode(digest('brio_expiredtoken', 'sha256'), 'hex'), now() - interval '10 days', now() - interval '1 day')
returning id as expired_token_id \gset

select is(
  (select count(*)::int from public.agent_tokens),
  3,
  'the owner can see the three tokens they just created'
);

select throws_ok(
  format($sql$insert into public.agent_tokens (user_id, name, token_prefix, token_hash, expires_at)
    values (%L, 'not mine', 'brio_dddddddd', encode(digest('brio_sneaky', 'sha256'), 'hex'), now() + interval '7 days')$sql$, :'other_id'::uuid),
  null,
  'a member cannot create a token for someone else''s user_id'
);

select throws_ok(
  'select token_hash from public.agent_tokens',
  'permission denied for table agent_tokens',
  'the owner cannot select token_hash even for their own row - column grant, not just RLS'
);

call test_helpers.clear_authentication();

-- Another member of the same community sees none of the owner's tokens.
call test_helpers.authenticate_as(:'other_id'::uuid);

select is(
  (select count(*)::int from public.agent_tokens),
  0,
  'a different member sees none of the owner''s tokens'
);

update public.agent_tokens set revoked_at = now() where id = :'valid_token_id'::uuid;

call test_helpers.clear_authentication();

select is(
  (select revoked_at from public.agent_tokens where id = :'valid_token_id'::uuid),
  null,
  'a different member''s update matches no row under RLS - the owner''s token stays unrevoked'
);

-- Revoking is the only update a member can make, and only forward.
call test_helpers.authenticate_as(:'owner_id'::uuid);

select lives_ok(
  format($sql$update public.agent_tokens set revoked_at = now() where id = %L$sql$, :'valid_token_id'::uuid),
  'the owner can revoke their own token'
);

select throws_ok(
  format($sql$update public.agent_tokens set revoked_at = null where id = %L$sql$, :'valid_token_id'::uuid),
  null,
  'a revoked token cannot be un-revoked'
);

select throws_ok(
  format($sql$update public.agent_tokens set name = 'renamed' where id = %L$sql$, :'valid_token_id'::uuid),
  'permission denied for table agent_tokens',
  'a member cannot change a token''s name via update - column grant only allows revoked_at'
);

call test_helpers.clear_authentication();

-- verify_agent_token() is anon-callable (no session exists yet when the
-- MCP server first sees a raw token).
set local role anon;

select is(
  (select public.verify_agent_token('brio_revokedtoken')),
  null,
  'verify_agent_token rejects a revoked token (called as anon)'
);

select is(
  (select public.verify_agent_token('brio_expiredtoken')),
  null,
  'verify_agent_token rejects an expired token'
);

select is(
  (select public.verify_agent_token('brio_does-not-exist')),
  null,
  'verify_agent_token rejects an unknown token'
);

select is(
  (select public.verify_agent_token(null)),
  null,
  'verify_agent_token rejects a null token'
);

reset role;

-- A fresh, still-valid token (created above, never revoked/expired).
call test_helpers.authenticate_as(:'owner_id'::uuid);
insert into public.agent_tokens (user_id, name, token_prefix, token_hash, expires_at)
values (:'owner_id'::uuid, 'still valid', 'brio_eeeeeeee', encode(digest('brio_stillvalid', 'sha256'), 'hex'), now() + interval '30 days')
returning id as still_valid_id \gset
call test_helpers.clear_authentication();

set local role anon;
select is(
  (select public.verify_agent_token('brio_stillvalid')),
  :'owner_id'::uuid,
  'verify_agent_token returns the owning user id for a valid token'
);
reset role;

select is(
  (select last_used_at is not null from public.agent_tokens where id = :'still_valid_id'::uuid),
  true,
  'a successful verification bumps last_used_at'
);

select is(
  (
    select count(*)::int
    from pg_policies
    where schemaname = 'public' and tablename = 'agent_tokens'
  ),
  3,
  'agent_tokens has exactly the three policies this migration added (select/insert/update own rows)'
);

select * from finish();
rollback;
