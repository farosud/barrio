// Runs once when the Next.js server starts. Logs a warning when the
// test-only AUTH_SKIP_EMAIL_CONFIRM switch is on (see
// lib/auth/skip-email-confirm-flag.ts).
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { warnSkipEmailConfirmOnStartup } = await import("./lib/auth/skip-email-confirm-flag");
    warnSkipEmailConfirmOnStartup();
  }
}
