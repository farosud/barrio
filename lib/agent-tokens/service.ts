import type { createClient } from "@/lib/supabase/server";
import { expiryDateFrom, generateAgentToken, type TokenExpiryDays } from "./token";
import type { AgentTokenSummary, CreatedAgentToken } from "./types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

const SAFE_COLUMNS = "id, name, token_prefix, created_at, expires_at, revoked_at, last_used_at";

type AgentTokenRow = {
  id: string;
  name: string;
  token_prefix: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
};

function toSummary(row: AgentTokenRow): AgentTokenSummary {
  return {
    id: row.id,
    name: row.name,
    tokenPrefix: row.token_prefix,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    lastUsedAt: row.last_used_at,
  };
}

/**
 * Every personal access token the signed-in caller has created, most
 * recent first - never the hash (supabase/migrations/.../ticket011_agent_tokens.sql
 * revokes column-level select on it even for the owner).
 */
export async function listMyAgentTokens(supabase: SupabaseServerClient): Promise<AgentTokenSummary[]> {
  const { data, error } = await supabase
    .from("agent_tokens")
    .select(SAFE_COLUMNS)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as AgentTokenRow[]).map(toSummary);
}

/**
 * Generates a new token (lib/agent-tokens/token.ts - unit tested) and
 * stores only its hash, under the caller's own row (RLS: insert own tokens
 * only). Returns the plaintext once; the caller must show it to the member
 * now, because it can never be retrieved again.
 */
export async function createAgentToken(
  supabase: SupabaseServerClient,
  userId: string,
  name: string,
  expiresInDays: TokenExpiryDays,
): Promise<CreatedAgentToken> {
  const generated = generateAgentToken();
  const expiresAt = expiryDateFrom(expiresInDays).toISOString();

  const { data, error } = await supabase
    .from("agent_tokens")
    .insert({
      user_id: userId,
      name,
      token_prefix: generated.tokenPrefix,
      token_hash: generated.tokenHash,
      expires_at: expiresAt,
    })
    .select(SAFE_COLUMNS)
    .single();
  if (error) throw new Error(error.message);

  return { ...toSummary(data as AgentTokenRow), token: generated.token };
}

/** Revoking is forward-only (RLS: with check (revoked_at is not null) - see the migration). */
export async function revokeAgentToken(supabase: SupabaseServerClient, tokenId: string): Promise<void> {
  const { error } = await supabase.from("agent_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", tokenId);
  if (error) throw new Error(error.message);
}
