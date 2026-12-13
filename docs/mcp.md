# MCP server (ticket 011)

A small, read-only MCP server so a member's own AI agent can read their Barrio plans. One server for every community - the community is chosen per call, not per endpoint. P0a only; OAuth 2.1 and write tools are later (see `AGENTS.md`).

## Where it lives

- Route handler: `app/mcp/route.ts` - `POST`/`GET`/`DELETE` on `/mcp`, built on the official SDK's `WebStandardStreamableHTTPServerTransport` (streamable HTTP over the Fetch `Request`/`Response` API, so it runs as a plain Next.js route handler with no Node-`http`-specific glue).
- Server + tools: `lib/mcp/server.ts` (registers the four tools, all `readOnlyHint`), `lib/mcp/tools.ts` (calls the same service layer and `lib/policy` the app uses), `lib/mcp/shape.ts` (pure response shaping - strips the feed's internal score, reduces other members to a first name, tags event descriptions as user content).
- Auth: `lib/mcp/auth.ts` (token verification + JWT minting), `lib/mcp/rate-limit.ts` (in-memory per-token limiter).
- Personal access tokens: `lib/agent-tokens/` (generation/hashing, the service layer, server actions) and the settings screen at `/profile/agent-access`.
- Schema: `supabase/migrations/20261213060001_ticket011_agent_tokens.sql` (the `agent_tokens` table and `verify_agent_token()`).

## Tools

All four are read-only (`readOnlyHint: true`, `destructiveHint: false`) and this server registers nothing else - there is no write tool anywhere in this codebase, so an unknown or write-style tool name (`set_rsvp`, `propose_event`, ...) simply doesn't exist for the SDK to dispatch to, and comes back as a normal "tool not found" error.

- **`list_my_communities`** - every community the caller belongs to (id, slug, name, role).
- **`get_week`** - the weekly feed for one community, with each card's reason line and no match score anywhere. `community_id` is optional: it defaults to the member's only community, and is required if they belong to more than one.
- **`get_event`** - time, zone, host **first name**, going/capacity counts and the source link. The address and online link only appear once the caller's own RSVP or role already allows it (same rule as the app - see "How RLS applies" below); the description is returned as `{ text, kind: "user_content" }` to mark it as untrusted member-authored text.
- **`list_my_rsvps`** - the caller's own upcoming RSVPs (going/maybe/waitlisted), optionally filtered to one community.

Every other P0a privacy rule carries over unchanged: no addresses before RSVP, no reliability score, no directories, no private profile fields (zones, availability, agent summary/preferences, the scout switch, un-toggled social handles), blocks respected. None of that is re-implemented in `lib/mcp` - it inherits it for free by running every query as the member through RLS (next section).

## How RLS applies (the auth design)

The ticket asks for "RLS and the same visibility rules as the app." There is no browser session here, so the server has to manufacture one for each call:

1. **The personal access token** (`lib/agent-tokens`) is a high-entropy random value with a recognizable prefix - `brio_` followed by 32 random bytes, hex-encoded (`brio_<64 hex chars>`, 256 bits of entropy). Only its sha-256 hex digest is ever stored (`agent_tokens.token_hash`); the plaintext is shown once, at creation, and never persisted. A short, non-secret prefix (`agent_tokens.token_prefix`) is kept so the settings screen can tell tokens apart.
2. **Verification** (`verify_agent_token(p_token text)`, in the migration) is a `security definer` SQL function - the same family as ticket 003's `get_invite_preview()`: anonymous-callable, because at this point there is no session yet for RLS to scope anything to. It hashes the incoming token, checks it isn't revoked or expired, bumps `last_used_at`, and returns the owning `user_id` - never anything about the token itself. `agent_tokens.token_hash` additionally has its `SELECT` privilege revoked from `authenticated` at the column level (not just an RLS row policy), so even the owner can never read their own hash back through the normal API - only `verify_agent_token()` (running as the function owner) can.
3. **Minting a short-lived JWT** (`lib/mcp/auth.ts`'s `mintMemberJwt()`): once a `user_id` comes back, the server signs a 60-second JWT (`sub: user_id`, `role: authenticated`, `aud: authenticated`) with the project's own JWT secret (`SUPABASE_JWT_SECRET`, read from `process.env` at runtime - see "Env" below), using the same shape GoTrue itself issues.
4. **A per-request Supabase client** (`createSupabaseForMember()`) is a plain `@supabase/supabase-js` client (not the cookie-based `lib/supabase/server.ts` - there's no cookie here) whose `Authorization` header carries that JWT. PostgREST verifies it against the same secret, sets the Postgres role to `authenticated` and `auth.uid()` to the token's `sub`, so **every query a tool makes runs under RLS as that member** - the exact policies the rest of the app is bound by, not a re-implementation. `lib/mcp/tools.ts` calls the same `lib/feed`, `lib/events`, `lib/rsvp`, `lib/communities` and `lib/policy` modules the UI does.

One small, deliberate change to existing code supports this: `getEventDetail()` (`lib/events/service.ts`) now takes an optional `callerUserId` - the MCP route already knows the caller from their token, and its client has no real GoTrue session for `supabase.auth.getUser()` (which calls GoTrue's own `/user` endpoint) to resolve against. Every existing caller is unaffected; the parameter is optional and defaults to the old `auth.getUser()` behavior.

A call for a community the caller doesn't belong to (`get_week`/`list_my_rsvps`'s `community_id`) returns a clear tool error ("you are not a member of that community") rather than a generic empty result - RLS already guarantees no cross-community data could leak either way.

## Personal access tokens (`/profile/agent-access`)

A member creates a token from `/profile/agent-access` (linked from `/profile`): a name and an expiry (7, 30 or 90 days - the only choices). The plaintext is shown exactly once, with a copy button, and is never stored or logged - only revoke it and create a new one if it's lost. The list below shows every token's name, prefix, status (active/expired/revoked), created/expires/last-used dates, and a revoke button. Revoking is forward-only (the database `UPDATE` policy only allows setting `revoked_at`, never clearing it).

## Rate limiting

A basic fixed-window limiter (`lib/mcp/rate-limit.ts`): 60 requests per rolling 60-second window, keyed by the token's hash (never the plaintext). It is **in-memory, per Node process** - this is fine for one local `next dev`/`next start`, but it is **not** shared across multiple server instances and resets on every restart. Good enough for P0a's local-only scope; a real deployment would need a shared store (e.g. Redis) instead.

## Trying it locally

```bash
pnpm db:start   # or pnpm db:reset the first time
pnpm dev        # next dev, serves /mcp on http://localhost:3000/mcp
```

1. Sign in, join a community, and open `/profile/agent-access`.
2. Create a token, choose an expiry, and copy the plaintext shown (e.g. `brio_ab12...`) - you won't see it again.
3. Call the server with it. Three ways:

**MCP Inspector CLI** (`@modelcontextprotocol/sdk`'s companion tool, no install needed):

```bash
pnpm dlx @modelcontextprotocol/inspector --cli http://localhost:3000/mcp \
  --method tools/list \
  --header "Authorization: Bearer brio_<your token>"

pnpm dlx @modelcontextprotocol/inspector --cli http://localhost:3000/mcp \
  --method tools/call --tool-name get_week \
  --header "Authorization: Bearer brio_<your token>"
```

**curl** (streamable HTTP is JSON-RPC over POST; the `Accept` header matters - the transport replies as an SSE event):

```bash
curl -s -X POST http://localhost:3000/mcp \
  -H "Authorization: Bearer brio_<your token>" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_my_communities","arguments":{}}}'
```

**Any MCP client config** (Claude Desktop, etc.) that supports a remote streamable-HTTP server with a bearer token - point it at `http://localhost:3000/mcp` with an `Authorization: Bearer brio_<your token>` header. There is no OAuth flow to click through in P0a; the token is the whole credential.

`lib/mcp/mcp.integration.test.ts` does the same thing programmatically with the real MCP Client SDK (`pnpm test:db`), and is the most precise "how do I call this" reference if the above drifts.

## Local only, no secrets committed

Everything this server needs (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET`) comes from `.env.local` (names only in `.env.example`, values from `pnpm exec supabase status -o env` for a local stack) and is read at runtime via `lib/supabase/env.ts` - never hardcoded, never committed. No hosting, deploy, or third-party account is involved anywhere in this ticket.
