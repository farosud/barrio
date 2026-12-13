import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SignJWT } from "jose";
import { getSupabaseAnonKey, getSupabaseJwtSecret, getSupabaseUrl } from "@/lib/supabase/env";

/**
 * How RLS applies to the MCP server (ticket 011, see docs/mcp.md):
 *
 * 1. A member's personal access token (lib/agent-tokens) arrives as the
 *    request's bearer token. verifyAgentTokenForMcp() calls
 *    verify_agent_token() - a security definer SQL function - which hashes
 *    it, checks it is not revoked/expired, and returns the owning user id.
 *    This is the only step that runs without RLS already narrowing things
 *    to one member, same as get_invite_preview()/redeem_invite() in
 *    ticket 003: there is no session yet, so nothing else could.
 * 2. mintMemberJwt() signs a short-lived (60s) custom JWT for that user id
 *    with the project's own JWT secret (read from env at runtime - never
 *    committed), matching the shape GoTrue itself issues (`sub`, `role:
 *    authenticated`, `aud: authenticated`).
 * 3. createSupabaseForMember() builds a plain supabase-js client (not the
 *    cookie-based lib/supabase/server.ts - there is no cookie here) that
 *    sends that JWT as its Authorization header. PostgREST verifies it
 *    against the same secret, sets the Postgres role to `authenticated`
 *    and `auth.uid()` to its `sub` claim, so every query a tool makes runs
 *    under RLS as that member - the exact same policies the app itself is
 *    bound by, not a re-implementation.
 */

const MEMBER_JWT_TTL_SECONDS = 60;

export type AgentTokenVerification = { ok: true; userId: string } | { ok: false };

function createAnonClient(): SupabaseClient {
  return createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Never logs or returns the raw token - only whether it was valid, and for whom. */
export async function verifyAgentTokenForMcp(rawToken: string): Promise<AgentTokenVerification> {
  const supabase = createAnonClient();
  const { data, error } = await supabase.rpc("verify_agent_token", { p_token: rawToken });
  if (error || typeof data !== "string") return { ok: false };
  return { ok: true, userId: data };
}

export async function mintMemberJwt(userId: string): Promise<string> {
  const secret = new TextEncoder().encode(getSupabaseJwtSecret());
  return new SignJWT({ role: "authenticated" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(userId)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime(`${MEMBER_JWT_TTL_SECONDS}s`)
    .sign(secret);
}

export function createSupabaseForMember(memberJwt: string): SupabaseClient {
  return createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    global: { headers: { Authorization: `Bearer ${memberJwt}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
