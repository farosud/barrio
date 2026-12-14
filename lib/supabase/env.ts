// Fails fast and clearly in dev if `.env.local` is missing the names from
// `.env.example`, instead of a confusing error from deep inside the
// Supabase client.

function requireEnv(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing ${name}. Copy .env.example to .env.local and fill it in with \`pnpm db:start\` running.`);
  }
  return value;
}

// Read NEXT_PUBLIC_* with a literal property access, never process.env[name]:
// Next.js only inlines these into the browser bundle when the name is
// written out, so a dynamic lookup is undefined in Client Components (the
// cover upload was the first browser-side Supabase client and hit this).
export function getSupabaseUrl(): string {
  return requireEnv("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export function getSupabaseAnonKey(): string {
  return requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** Google OAuth is only offered once both of these are set (never committed - see .env.example). */
export function isGoogleOAuthEnabled(): boolean {
  return Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID) && Boolean(process.env.GOOGLE_OAUTH_CLIENT_SECRET);
}

/**
 * The local stack's JWT signing secret (ticket 011) - used only by
 * lib/mcp/auth.ts to mint a short-lived per-request token for a member once
 * their personal access token has been verified. Read from `supabase
 * status -o env`'s `JWT_SECRET`, never committed - see docs/mcp.md.
 */
export function getSupabaseJwtSecret(): string {
  return requireEnv("SUPABASE_JWT_SECRET", process.env.SUPABASE_JWT_SECRET);
}
