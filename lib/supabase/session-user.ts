import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type SessionUser = { id: string; email: string | null };

/**
 * Who is signed in, read from the access token's verified claims instead of
 * asking the auth server (`auth.getUser()` is a network round trip of
 * 130-170 ms on every call). The token's signature and expiry are checked
 * locally against the project's published signing keys, and proxy.ts still
 * asks the auth server about the session once per request, so a revoked
 * session is caught there. Projects without asymmetric signing keys
 * (the local Supabase stack) fall back to the network call inside `getClaims`.
 *
 * Use this for page and Server Action guards. Anything that needs the
 * auth server's own view of the user (changing the email or password,
 * deleting the account) should keep calling `auth.getUser()`.
 */
export async function getSessionUser(supabase: SupabaseServerClient): Promise<SessionUser | null> {
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
}
