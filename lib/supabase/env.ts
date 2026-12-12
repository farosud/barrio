// Fails fast and clearly in dev if `.env.local` is missing the names from
// `.env.example`, instead of a confusing error from deep inside the
// Supabase client.

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Copy .env.example to .env.local and fill it in with \`pnpm db:start\` running.`);
  }
  return value;
}

export function getSupabaseUrl(): string {
  return requireEnv("NEXT_PUBLIC_SUPABASE_URL");
}

export function getSupabaseAnonKey(): string {
  return requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

/** Google OAuth is only offered once both of these are set (never committed - see .env.example). */
export function isGoogleOAuthEnabled(): boolean {
  return Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID) && Boolean(process.env.GOOGLE_OAUTH_CLIENT_SECRET);
}
