// Test-only switch to skip the sign-up email code (Emi, 14 Dec 2026: no email
// provider is wired yet, so verification codes never arrive and he can't test
// creating new users). OFF unless the server-side AUTH_SKIP_EMAIL_CONFIRM is
// exactly "1", and never on when VERCEL_ENV is "production", whatever the
// flag says. Server-side on purpose: never NEXT_PUBLIC_, so it is never in
// browser code. Remove it once a real email sender exists.

type Env = Partial<Record<string, string | undefined>>;

export function isSkipEmailConfirmRequested(env: Env = process.env): boolean {
  return env.AUTH_SKIP_EMAIL_CONFIRM === "1";
}

export function isSkipEmailConfirmEnabled(env: Env = process.env): boolean {
  if (env.VERCEL_ENV === "production") return false;
  return isSkipEmailConfirmRequested(env);
}

/** Logs once at server startup (instrumentation.ts) when the flag is set. Never logs secrets. */
export function warnSkipEmailConfirmOnStartup(env: Env = process.env, log: (message: string) => void = console.warn): void {
  if (!isSkipEmailConfirmRequested(env)) return;
  if (env.VERCEL_ENV === "production") {
    log("[barrio] AUTH_SKIP_EMAIL_CONFIRM is set but VERCEL_ENV is production: ignored, email confirmation stays required.");
    return;
  }
  log("[barrio] WARNING: AUTH_SKIP_EMAIL_CONFIRM=1 - sign-up skips the email code (test mode). Never use this in production.");
}
