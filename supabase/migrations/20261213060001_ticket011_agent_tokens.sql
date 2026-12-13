-- Ticket 011: personal access tokens for the read-only MCP server.
--
-- A member creates a token in the app (name + expiry choice); the plaintext
-- is shown once and never stored - only a sha-256 hex digest. The MCP route
-- handler (lib/mcp) verifies an incoming token through verify_agent_token(),
-- a security definer function in the same "anonymous-callable, narrow read"
-- family as get_invite_preview() (20261212221812_invite_functions.sql): it
-- is the only way to turn a raw token into a user id, since the MCP server
-- has no session yet when it receives one. Once verified, the server mints
-- a short-lived JWT for that user (lib/mcp/auth.ts) so every tool call runs
-- as that member through RLS, the same as the rest of the app - this table
-- and function are infrastructure for that handshake, not a new data path
-- into the app's own tables.
--
-- token_hash is never selectable by `authenticated` (column-level grant
-- below) even though RLS would otherwise let a member select their own
-- row - defense in depth, and what the "hash never exposed" pgTAP test
-- checks. verify_agent_token() itself runs as the function owner, which is
-- not subject to column grants, so it can still read the hash to compare.

create table public.agent_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  name text not null,
  -- First ~12 chars of the plaintext token ("brio_1a2b3c4d"), shown in the
  -- token list so a member can tell tokens apart - not enough to guess the
  -- rest (32 random bytes, hex-encoded, follow the prefix).
  token_prefix text not null,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  constraint agent_tokens_name_check check (char_length(btrim(name)) between 1 and 100),
  constraint agent_tokens_prefix_check check (token_prefix like 'brio\_%'),
  constraint agent_tokens_expiry_check check (expires_at > created_at)
);

create index agent_tokens_user_id_idx on public.agent_tokens (user_id);

alter table public.agent_tokens enable row level security;

-- Members only ever see their own tokens (list screen at /profile/agent-access).
create policy "agent_tokens read own tokens"
  on public.agent_tokens for select
  to authenticated
  using (user_id = auth.uid());

-- Created directly by the owning member (lib/agent-tokens/service.ts) - the
-- plaintext/hash/prefix are generated client-side in lib/agent-tokens/token.ts
-- (unit tested) before this insert, same split as every other write in this
-- app between "decide what to write" (TS) and "who's allowed to write it"
-- (RLS/SQL).
create policy "agent_tokens insert own tokens"
  on public.agent_tokens for insert
  to authenticated
  with check (user_id = auth.uid());

-- Revoking is the only update a member can make to their own token, and
-- only forward (never clears revoked_at once set) - see the column grant
-- below, which further restricts this to the revoked_at column alone.
create policy "agent_tokens revoke own tokens"
  on public.agent_tokens for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and revoked_at is not null);

revoke select on public.agent_tokens from authenticated, anon;
grant select (id, user_id, name, token_prefix, created_at, expires_at, revoked_at, last_used_at)
  on public.agent_tokens to authenticated;

revoke insert on public.agent_tokens from anon;
grant insert (user_id, name, token_prefix, token_hash, expires_at) on public.agent_tokens to authenticated;

revoke update on public.agent_tokens from authenticated, anon;
grant update (revoked_at) on public.agent_tokens to authenticated;

-- Verifies a raw "brio_..." token: valid, not revoked, not expired. Returns
-- the owning user id (for the MCP server to mint a short-lived JWT from) or
-- null. Bumps last_used_at on every successful verification. Anonymous
-- callable like get_invite_preview() - there is no session yet at this
-- point - but unlike get_invite_preview() this never returns anything about
-- the token itself (not even whether one existed), only a user id or null.
create function public.verify_agent_token(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  computed_hash text;
  found record;
begin
  if p_token is null or p_token = '' then
    return null;
  end if;

  computed_hash := encode(digest(p_token, 'sha256'), 'hex');

  select id, user_id, revoked_at, expires_at into found
  from public.agent_tokens
  where token_hash = computed_hash;

  if found.id is null then
    return null;
  end if;

  if found.revoked_at is not null or found.expires_at <= now() then
    return null;
  end if;

  update public.agent_tokens set last_used_at = now() where id = found.id;

  return found.user_id;
end;
$$;

grant execute on function public.verify_agent_token(text) to anon, authenticated;
